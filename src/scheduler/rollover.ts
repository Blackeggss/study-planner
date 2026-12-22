import type { Block, StudyWindow } from '../model/types'
import { addDays, addMinutes, dateKey, minutesBetween } from '../model/time'
import { freeSlots } from './freeSlots'

export interface RolloverResult {
  /** 繰り越した元の予定（carriedTo を付けたもの。「やらなかった」記録として元の日に残る） */
  originals: Block[]
  /** 繰り越し先に作った予定 */
  created: Block[]
}

const SNAP = 10 * 60000
const ceilSnap = (d: Date) => new Date(Math.ceil(d.getTime() / SNAP) * SNAP)

/**
 * 日付が変わったときの繰り越し。
 * 対象: 今日より前の日の、チェックを外した（status='skipped'）勉強の予定で、まだ繰り越していないもの。
 *       固定の予定は対象外。時刻が過ぎてチェックが付いたままの予定は「やった」扱いなので動かさない。
 * 置き場所: 今日の勉強可能時間の空き（今の時刻以降）に同じ長さで入れる。入らなければ翌日以降（最大1週間）、
 *           それでも入らなければ今日の最後の予定の後ろ。
 * 新しい予定の id は `carry:<元の id>` なので、PC と iPhone が別々に繰り越しても重複しない。
 */
export function rollover(blocks: Block[], windows: StudyWindow[], now: Date, breakMinutes = 10): RolloverResult {
  const today = dateKey(now)
  const ids = new Set(blocks.map((b) => b.id))
  const targets = blocks
    .filter((b) => !b.deleted && b.kind !== 'fixed' && b.status === 'skipped' && !b.carriedTo && dateKey(new Date(b.start)) < today)
    .filter((b) => !ids.has(`carry:${b.id}`))
    .sort((a, b) => a.start.localeCompare(b.start))

  const originals: Block[] = []
  const created: Block[] = []
  const occupied = () => [...blocks.filter((b) => !b.deleted), ...created]

  for (const b of targets) {
    const minutes = minutesBetween(new Date(b.start), new Date(b.end))
    let start: Date | undefined
    for (let i = 0; i < 7 && !start; i++) {
      const day = addDays(today, i)
      const slot = freeSlots(day, windows, occupied(), now)
        .map((s) => ({ start: ceilSnap(s.start), end: s.end }))
        .find((s) => minutesBetween(s.start, s.end) >= minutes)
      if (slot) start = slot.start
    }
    if (!start) {
      const todays = occupied().filter((x) => dateKey(new Date(x.start)) === today)
      const last = todays.reduce((m, x) => Math.max(m, new Date(x.end).getTime()), now.getTime())
      start = ceilSnap(addMinutes(new Date(last), todays.length ? breakMinutes : 0))
    }
    const id = `carry:${b.id}`
    created.push({
      ...b,
      id,
      start: start.toISOString(),
      end: addMinutes(start, minutes).toISOString(),
      status: 'planned',
      actualMinutes: undefined,
      locked: false,
      source: 'manual',
      carriedFrom: b.id,
      carriedTo: undefined,
      updatedAt: now.toISOString(),
    })
    originals.push({ ...b, carriedTo: id, updatedAt: now.toISOString() })
  }
  return { originals, created }
}
