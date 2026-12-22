import { expect, it } from 'vitest'
import { rollover } from './rollover'
import type { Block, StudyWindow } from '../model/types'
import { at } from '../model/time'

const blk = (id: string, date: string, s: string, e: string, p: Partial<Block> = {}): Block => ({
  id, updatedAt: '', kind: 'study', title: id, taskId: null, subjectId: null,
  start: at(date, s).toISOString(), end: at(date, e).toISOString(), status: 'planned', locked: false, source: 'auto', ...p,
})
const win = (s: string, e: string): StudyWindow[] => [0, 1, 2, 3, 4, 5, 6].map((d) => ({ id: `w${d}`, updatedAt: '', weekday: d, startTime: s, endTime: e }))
const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5)

it('前の日のやらなかった予定だけを、今日の空き時間へ同じ長さで回す', () => {
  const blocks = [
    blk('skip', '2026-12-21', '19:00', '20:00', { status: 'skipped' }),
    blk('done', '2026-12-21', '20:00', '21:00'), // 時刻が過ぎてチェックが付いたまま = やった
    blk('fixed', '2026-12-21', '08:00', '15:00', { kind: 'fixed', status: 'skipped' }),
    blk('today', '2026-12-22', '09:00', '10:00'),
  ]
  const r = rollover(blocks, win('09:00', '22:00'), at('2026-12-22', '00:05'))
  expect(r.created.map((b) => [b.id, hm(b.start), hm(b.end), b.status])).toEqual([['carry:skip', '10:00', '11:00', 'planned']])
  expect(r.originals.map((b) => [b.id, b.carriedTo, b.status])).toEqual([['skip', 'carry:skip', 'skipped']])

  // 2回目は何もしない
  const again = rollover([...blocks.filter((b) => b.id !== 'skip'), ...r.originals, ...r.created], win('09:00', '22:00'), at('2026-12-22', '00:10'))
  expect(again.created).toEqual([])
})

it('勉強可能時間に入らなければ今日の最後の予定の後ろへ', () => {
  const blocks = [blk('skip', '2026-12-21', '19:00', '20:00', { status: 'skipped' }), blk('t', '2026-12-22', '09:00', '10:00')]
  const r = rollover(blocks, [], at('2026-12-22', '00:05'))
  expect(hm(r.created[0].start)).toBe('10:10')
})
