import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { newId, nowIso } from '../model/id'
import { at, dateKey } from '../model/time'
import { DEFAULT_SETTINGS, type Block, type TimerSession } from '../model/types'
import { reflowAfter } from './reflow'

const OVERRUN_CHECK_MS = 30_000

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

async function notify(title: string, body: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) await reg.showNotification(title, { body, tag: 'overrun' })
  else new Notification(title, { body })
}

export function useStopwatch() {
  const running = useLiveQuery(() => db.timers.filter((t) => !t.deleted && t.end === null).first(), [])
  const [, setTick] = useState(0)

  // 表示更新（1秒ごと）
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setTick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [running])

  // 予定終了を超えたら通知し、後ろの予定を組み直す
  useEffect(() => {
    if (!running?.blockId) return
    const check = async () => {
      const block = running.blockId ? await db.blocks.get(running.blockId) : undefined
      const now = new Date()
      if (!block || new Date(block.end) > now) return
      if (!running.overrunNotified) {
        await notify('予定の時間を過ぎました', `「${running.title}」はストップウォッチの時間で記録し、後ろの予定をずらします`)
        await db.timers.update(running.id, { overrunNotified: true, updatedAt: nowIso() })
      }
      const settings = (await db.settings.get('settings')) ?? DEFAULT_SETTINGS
      const from = at(dateKey(now), '00:00').toISOString()
      const sameDayAndLater = await db.blocks.where('start').aboveOrEqual(from).toArray()
      const moved = reflowAfter(sameDayAndLater, running.blockId, now, settings.breakMinutes)
      if (moved.length) await db.blocks.bulkPut(moved)
    }
    void check()
    const id = setInterval(check, OVERRUN_CHECK_MS)
    return () => clearInterval(id)
  }, [running])

  const start = async (target: TimerTarget) => {
    if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission()
    const now = nowIso()
    const session: TimerSession = { id: newId(), updatedAt: now, start: now, end: null, ...target }
    await db.timers.add(session)
  }

  const stop = async () => {
    if (!running) return
    await db.timers.update(running.id, { end: nowIso(), updatedAt: nowIso() })
  }

  /** 題名の切り替え = 今の区間を閉じて、新しい題名で次の区間を始める */
  const switchTo = async (target: TimerTarget) => {
    await stop()
    await start(target)
  }

  const elapsedMs = running ? Date.now() - new Date(running.start).getTime() : 0
  return { running, elapsedMs, start, stop, switchTo }
}
