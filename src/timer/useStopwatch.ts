import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { newId, nowIso } from '../model/id'
import { at, dateKey } from '../model/time'
import { DEFAULT_SETTINGS, type Block, type TimerSession } from '../model/types'
import { reflowAfter } from './reflow'

const OVERRUN_CHECK_MS = 30_000
const RUN_KEY = 'stopwatchRun'

/** 今の時刻にかかっている予定、なければ今日このあと最初の予定 */
export async function currentOrNextBlock(now = new Date()): Promise<Block | undefined> {
  const end = at(dateKey(now), '23:59').toISOString()
  const today = await db.blocks
    .where('start')
    .between(at(dateKey(now), '00:00').toISOString(), end, true, true)
    .filter((b) => !b.deleted && b.kind !== 'fixed' && b.status === 'planned')
    .sortBy('start')
  return today.find((b) => new Date(b.start) <= now && now < new Date(b.end)) ?? today.find((b) => new Date(b.start) > now)
}

export interface TimerTarget {
  title: string
  blockId: string | null
  taskId: string | null
  subjectId: string | null
}

export const targetOf = (b: Block): TimerTarget => ({ title: b.title, blockId: b.id, taskId: b.taskId, subjectId: b.subjectId })

/** 計測中・一時停止中の1回分の状態（端末ごと。meta テーブルに保存） */
interface RunState {
  runId: string
  target: TimerTarget
}

async function notify(title: string, body: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) await reg.showNotification(title, { body, tag: 'overrun' })
  else new Notification(title, { body })
}

/**
 * ストップウォッチ。
 * 開始 → (一時停止 ⇄ 再開) → 記録 で1回分。リセットはその回の区間をすべて取り消す。
 * 一時停止・題名の切り替えのたびに区間（TimerSession）を閉じて、再開時に新しい区間を作る。
 */
export type Stopwatch = ReturnType<typeof useStopwatch>

export function useStopwatch() {
  const run = useLiveQuery(async () => (await db.meta.get(RUN_KEY))?.value as RunState | undefined, [])
  const sessions =
    useLiveQuery(async () => (run ? db.timers.filter((t) => t.runId === run.runId && !t.deleted).toArray() : []), [run?.runId]) ?? []
  const open = sessions.find((t) => t.end === null)
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!open) return
    const id = setInterval(() => setTick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [open])

  // 予定終了を超えたら通知し、後ろの予定を組み直す
  useEffect(() => {
    if (!open?.blockId) return
    const check = async () => {
      const block = open.blockId ? await db.blocks.get(open.blockId) : undefined
      const now = new Date()
      if (!block || new Date(block.end) > now) return
      const fresh = await db.timers.get(open.id)
      if (fresh && !fresh.overrunNotified) {
        await notify('予定の時間を過ぎました', `「${open.title}」はストップウォッチの時間で記録し、後ろの予定をずらします`)
        await db.timers.update(open.id, { overrunNotified: true, updatedAt: nowIso() })
      }
      const settings = (await db.settings.get('settings')) ?? DEFAULT_SETTINGS
      const from = at(dateKey(now), '00:00').toISOString()
      const sameDayAndLater = await db.blocks.where('start').aboveOrEqual(from).toArray()
      const moved = reflowAfter(sameDayAndLater, open.blockId, now, settings.breakMinutes)
      if (moved.length) await db.blocks.bulkPut(moved)
    }
    void check()
    const id = setInterval(check, OVERRUN_CHECK_MS)
    return () => clearInterval(id)
  }, [open?.id, open?.blockId])

  const openSession = async (runId: string, target: TimerTarget) => {
    const now = nowIso()
    const session: TimerSession = { id: newId(), updatedAt: now, start: now, end: null, runId, ...target }
    await db.timers.add(session)
  }
  const closeOpen = async () => {
    if (open) await db.timers.update(open.id, { end: nowIso(), updatedAt: nowIso() })
  }

  const start = async (target: TimerTarget) => {
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
    const runId = newId()
    await db.meta.put({ key: RUN_KEY, value: { runId, target } satisfies RunState })
    await openSession(runId, target)
  }
  const pause = closeOpen
  const resume = async () => {
    if (run && !open) await openSession(run.runId, run.target)
  }
  /** 記録して終了 */
  const finish = async () => {
    await closeOpen()
    await db.meta.delete(RUN_KEY)
  }
  /** この回の計測を取り消す */
  const reset = async () => {
    const now = nowIso()
    await db.timers.bulkPut(sessions.map((s) => ({ ...s, end: s.end ?? now, deleted: true, updatedAt: now })))
    await db.meta.delete(RUN_KEY)
  }
  /** 題名の切り替え。計測中なら区間を分ける */
  const switchTo = async (target: TimerTarget) => {
    if (!run) return
    await db.meta.put({ key: RUN_KEY, value: { ...run, target } satisfies RunState })
    if (open) {
      await closeOpen()
      await openSession(run.runId, target)
    }
  }

  const elapsedMs = sessions.reduce((s, t) => s + ((t.end ? new Date(t.end).getTime() : Date.now()) - new Date(t.start).getTime()), 0)
  return { run, running: !!open, paused: !!run && !open, elapsedMs, start, pause, resume, finish, reset, switchTo }
}
