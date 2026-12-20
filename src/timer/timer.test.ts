import { describe, expect, it } from 'vitest'
import { reflowAfter } from './reflow'
import { studyIntervals } from './studyTime'
import type { Block, TimerSession } from '../model/types'
import { at } from '../model/time'

const D = '2026-12-21'
const blk = (id: string, s: string, e: string, kind: Block['kind'] = 'study'): Block => ({
  id, updatedAt: '', kind, title: id, taskId: null, subjectId: null,
  start: at(D, s).toISOString(), end: at(D, e).toISOString(), status: 'planned', locked: false, source: 'auto',
})
const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5)

describe('studyIntervals', () => {
  it('ストップウォッチがあればそちらを優先し、計っていない時間は予定から数える', () => {
    const blocks = [blk('数学', '19:00', '20:00')]
    const timers: TimerSession[] = [{ id: 't', updatedAt: '', title: '数学', blockId: '数学', taskId: null, subjectId: null, start: at(D, '19:10').toISOString(), end: at(D, '20:30').toISOString() }]
    const r = studyIntervals(blocks, timers, at(D, '23:00'))
    const total = r.reduce((s, i) => s + (i.end.getTime() - i.start.getTime()) / 60000, 0)
    expect(total).toBe(90) // 予定19:00-19:10 の10分 + ストップウォッチ80分
  })
  it('まだ来ていない予定と固定予定は数えない', () => {
    const r = studyIntervals([blk('英語', '19:00', '20:00'), blk('学校', '08:00', '15:00', 'fixed')], [], at(D, '19:30'))
    expect(r.map((i) => (i.end.getTime() - i.start.getTime()) / 60000)).toEqual([30])
  })
})

describe('reflowAfter', () => {
  it('超過分だけ後ろの予定をずらし、間隔を保つ', () => {
    const blocks = [blk('A', '19:00', '20:00'), blk('B', '20:10', '21:00'), blk('C', '21:10', '22:00'), blk('D', '23:00', '23:30')]
    const moved = reflowAfter(blocks, 'A', at(D, '20:20'))
    expect(moved.map((b) => [b.id, hm(b.start)])).toEqual([['B', '20:20'], ['C', '21:20']])
  })
  it('固定予定は動かさず、ぶつかる予定はその後ろへ回す', () => {
    const blocks = [blk('A', '17:00', '18:00'), blk('B', '18:00', '18:30'), blk('夕食', '18:40', '19:20', 'fixed')]
    const moved = reflowAfter(blocks, 'A', at(D, '18:20'))
    expect(moved.map((b) => [b.id, hm(b.start), hm(b.end)])).toEqual([['B', '19:20', '19:50']])
  })
})

import { bucketize } from './buckets'
describe('bucketize', () => {
  it('時間をまたぐ区間を枠ごとに分ける', () => {
    const iv = [{ start: at(D, '09:40'), end: at(D, '10:30'), title: '', subjectId: 's', taskId: null, source: 'timer' as const }]
    const r = bucketize(iv, [at(D, '09:00'), at(D, '10:00'), at(D, '11:00')])
    expect(r.map((m) => m.get('s'))).toEqual([20, 30])
  })
})
