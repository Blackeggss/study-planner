import type { Block, Settings, StudyWindow, Task } from '../model/types'
import { addDays, addMinutes, at, dateKey, minutesBetween } from '../model/time'
import { freeSlots, type Interval } from './freeSlots'

export interface AllocateInput {
  now: Date
  tasks: Task[]
  blocks: Block[]
  windows: StudyWindow[]
  settings: Settings
  newId: () => string
}

export interface Shortage {
  taskId: string
  /** 期日までに入りきらなかった量（毎日やる課題は 0 で、minutes に足りない時間） */
  amount: number
  minutes: number
}

export interface AllocateResult {
  /** 自動分散で作り直した予定（未来の・ロックされていない study Block の新しい集合） */
  planned: Block[]
  shortages: Shortage[]
}

/** 自動分散で作り直してよい Block（未来・未完了・ロックなし・自動生成） */
export const isReplaceable = (b: Block, now: Date) =>
  !b.deleted && !b.locked && b.status === 'planned' && b.kind === 'study' && (b.source === 'auto' || b.source === 'claude') && new Date(b.start) >= now

/**
 * 決定的な日割りアルゴリズム（オフラインでも動く）。
 * 1. 動かせない予定（固定・手動・完了・過去）を空き枠から引く
 * 2. 日ごとに、期日が近い→優先度が高い順に「1日の目標量」まで詰める
 *    目標量 = max(1回あたりの量, 残量 ÷ 期日までの残り日数)
 * 3. 入りきらない分は shortages として返す（プレビューで警告表示）
 * Claude はこの結果を土台に、難易度の配置や教科の偏りを調整した提案を書き戻せる。
 */
export function allocate(input: AllocateInput): AllocateResult {
  const { now, tasks, blocks, windows, settings } = input
  const fixed = blocks.filter((b) => !b.deleted && !isReplaceable(b, now))

  const remaining = new Map<string, number>()
  for (const t of tasks) {
    if (t.deleted || t.daily) continue
    const reserved = fixed
      .filter((b) => b.taskId === t.id && b.status === 'planned' && new Date(b.start) >= now)
      .reduce((s, b) => s + (b.amount ?? 0), 0)
    const r = t.totalAmount - t.doneAmount - reserved
    if (r > 0) remaining.set(t.id, r)
  }

  const active = tasks.filter((t) => remaining.has(t.id))
  const dailies = tasks.filter((t) => !t.deleted && t.daily)
  const lastDue = [...active, ...dailies].reduce((m, t) => (t.dueDate > m ? t.dueDate : m), dateKey(now))
  const planned: Block[] = []
  const dailyShort = new Map<string, number>()

  const push = (t: Task, start: Date, end: Date, amount?: number) =>
    planned.push({
      id: input.newId(),
      updatedAt: now.toISOString(),
      kind: 'study',
      title: t.title,
      taskId: t.id,
      subjectId: t.subjectId,
      start: start.toISOString(),
      end: end.toISOString(),
      amount,
      status: 'planned',
      locked: false,
      source: 'auto',
    })

  for (let day = dateKey(now); day <= lastDue; day = addDays(day, 1)) {
    const slots = freeSlots(day, windows, [...fixed, ...planned], now)
    /** 期日当日で時刻指定があれば、その時刻までに終わる枠だけ使う */
    const deadlineOf = (t: Task) => (t.dueTime && t.dueDate === day ? at(day, t.dueTime) : undefined)

    // 1) 毎日やる課題: その日にまだ入っていなければ1コマ置く
    for (const t of dailies) {
      const d = t.daily!
      if (day > t.dueDate || (t.startDate && day < t.startDate)) continue
      if (d.weekdays && !d.weekdays.includes(at(day, '00:00').getDay())) continue
      const already = [...fixed, ...planned].some((b) => b.taskId === t.id && !b.deleted && dateKey(new Date(b.start)) === day)
      if (already) continue
      const got = take(slots, d.minutes, settings.breakMinutes, deadlineOf(t))
      if (got) push(t, got.start, got.end)
      else dailyShort.set(t.id, (dailyShort.get(t.id) ?? 0) + d.minutes)
    }

    // 2) 量のある課題: 期日が近い→優先度が高い順に、1日の目標量まで
    const todays = active
      .filter((t) => (remaining.get(t.id) ?? 0) > 0 && t.dueDate >= day && (!t.startDate || t.startDate <= day))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.priority - a.priority)

    const target = new Map<string, number>()
    for (const t of todays) {
      const daysLeft = Math.max(1, daysBetween(day, t.dueDate) + 1)
      target.set(t.id, Math.max(t.amountPerSession, Math.ceil((remaining.get(t.id) ?? 0) / daysLeft)))
    }

    let progress = true
    while (progress) {
      progress = false
      for (const t of todays) {
        const want = Math.min(target.get(t.id) ?? 0, remaining.get(t.id) ?? 0, t.amountPerSession)
        if (want <= 0) continue
        let amount = 0
        if (t.split?.length) {
          // 分割指定: 全コマがその日に入るときだけ置く
          const trial = slots.map((x) => ({ ...x }))
          const parts = t.split.map((m) => take(trial, m, settings.breakMinutes, deadlineOf(t)))
          if (parts.some((x) => !x)) continue
          slots.splice(0, slots.length, ...trial)
          amount = want
          parts.forEach((x, i) => push(t, x!.start, x!.end, i === 0 ? amount : undefined))
        } else {
          const deadline = deadlineOf(t)
          const slot = slots.find((s) => minutesBetween(s.start, clip(s.end, deadline)) >= settings.minBlockMinutes)
          if (!slot) continue
          const room = Math.min(minutesBetween(slot.start, clip(slot.end, deadline)), settings.maxBlockMinutes)
          amount = Math.min(want, Math.floor(room / t.unit.minutesPerUnit))
          if (amount <= 0) continue
          const minutes = Math.max(settings.minBlockMinutes, Math.ceil(amount * t.unit.minutesPerUnit))
          const got = take(slots, Math.min(minutes, room), settings.breakMinutes, deadline)!
          push(t, got.start, got.end, amount)
        }
        remaining.set(t.id, (remaining.get(t.id) ?? 0) - amount)
        target.set(t.id, (target.get(t.id) ?? 0) - amount)
        progress = true
      }
    }
  }

  const shortages: Shortage[] = [
    ...active
      .filter((t) => (remaining.get(t.id) ?? 0) > 0)
      .map((t) => {
        const amount = remaining.get(t.id) ?? 0
        return { taskId: t.id, amount, minutes: Math.ceil(amount * t.unit.minutesPerUnit) }
      }),
    ...[...dailyShort].map(([taskId, minutes]) => ({ taskId, amount: 0, minutes })),
  ]

  return { planned, shortages }
}

const clip = (end: Date, deadline?: Date) => (deadline && deadline < end ? deadline : end)

/** 空き枠の先頭から minutes 分を取り、枠を縮める。入らなければ undefined */
function take(slots: Interval[], minutes: number, breakMinutes: number, deadline?: Date): Interval | undefined {
  const slot = slots.find((s) => minutesBetween(s.start, clip(s.end, deadline)) >= minutes)
  if (!slot) return undefined
  const got = { start: slot.start, end: addMinutes(slot.start, minutes) }
  slot.start = addMinutes(got.end, breakMinutes)
  if (slot.start >= slot.end) slots.splice(slots.indexOf(slot), 1)
  return got
}

function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000)
}
