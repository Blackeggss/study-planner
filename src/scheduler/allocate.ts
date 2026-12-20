import type { Block, Settings, StudyWindow, Task } from '../model/types'
import { addDays, addMinutes, dateKey, minutesBetween } from '../model/time'
import { freeSlots } from './freeSlots'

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
  /** 期日までに入りきらなかった量 */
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
    if (t.deleted) continue
    const reserved = fixed
      .filter((b) => b.taskId === t.id && b.status === 'planned' && new Date(b.start) >= now)
      .reduce((s, b) => s + (b.amount ?? 0), 0)
    const r = t.totalAmount - t.doneAmount - reserved
    if (r > 0) remaining.set(t.id, r)
  }

  const active = tasks.filter((t) => remaining.has(t.id))
  const lastDue = active.reduce((m, t) => (t.dueDate > m ? t.dueDate : m), dateKey(now))
  const planned: Block[] = []

  for (let day = dateKey(now); day <= lastDue; day = addDays(day, 1)) {
    const slots = freeSlots(day, windows, [...fixed, ...planned], now)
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
        const slot = slots.find((s) => minutesBetween(s.start, s.end) >= settings.minBlockMinutes)
        if (!slot) break
        const room = Math.min(minutesBetween(slot.start, slot.end), settings.maxBlockMinutes)
        const amount = Math.min(want, Math.floor(room / t.unit.minutesPerUnit))
        if (amount <= 0) continue
        const minutes = Math.max(settings.minBlockMinutes, Math.ceil(amount * t.unit.minutesPerUnit))
        const start = slot.start
        const end = addMinutes(start, Math.min(minutes, room))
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
        slot.start = addMinutes(end, settings.breakMinutes)
        if (slot.start >= slot.end) slots.splice(slots.indexOf(slot), 1)
        remaining.set(t.id, (remaining.get(t.id) ?? 0) - amount)
        target.set(t.id, (target.get(t.id) ?? 0) - amount)
        progress = true
      }
    }
  }

  const shortages: Shortage[] = active
    .filter((t) => (remaining.get(t.id) ?? 0) > 0)
    .map((t) => {
      const amount = remaining.get(t.id) ?? 0
      return { taskId: t.id, amount, minutes: Math.ceil(amount * t.unit.minutesPerUnit) }
    })

  return { planned, shortages }
}

function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000)
}
