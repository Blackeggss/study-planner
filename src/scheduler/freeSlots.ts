import type { Block, StudyWindow } from '../model/types'
import { at } from '../model/time'

export interface Interval {
  start: Date
  end: Date
}

/** 区間 a から区間群 cuts を引く */
export function subtract(a: Interval[], cuts: Interval[]): Interval[] {
  let out = a
  for (const c of cuts) {
    const next: Interval[] = []
    for (const s of out) {
      if (c.end <= s.start || c.start >= s.end) {
        next.push(s)
        continue
      }
      if (c.start > s.start) next.push({ start: s.start, end: c.start })
      if (c.end < s.end) next.push({ start: c.end, end: s.end })
    }
    out = next
  }
  return out
}

/**
 * その日の空き枠 = 曜日の勉強可能時間帯 − 既に入っている予定（固定・ロック済み・完了など）
 * 日をまたぐ窓（例 22:00〜01:00）は endTime <= startTime で表す。
 */
export function freeSlots(date: string, windows: StudyWindow[], occupied: Block[], notBefore?: Date): Interval[] {
  const weekday = at(date, '00:00').getDay()
  const base: Interval[] = windows
    .filter((w) => !w.deleted && w.weekday === weekday)
    .map((w) => {
      const start = at(date, w.startTime)
      const end = at(date, w.endTime)
      if (end <= start) end.setDate(end.getDate() + 1)
      return { start, end }
    })
  const cuts: Interval[] = occupied.filter((b) => !b.deleted).map((b) => ({ start: new Date(b.start), end: new Date(b.end) }))
  if (notBefore) cuts.push({ start: new Date(0), end: notBefore })
  return subtract(base, cuts).sort((x, y) => x.start.getTime() - y.start.getTime())
}
