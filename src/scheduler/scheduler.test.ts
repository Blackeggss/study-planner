import { describe, expect, it } from 'vitest'
import { allocate } from './allocate'
import { freeSlots } from './freeSlots'
import { diffBlocks } from './diff'
import { DEFAULT_SETTINGS, type Block, type StudyWindow, type Task } from '../model/types'
import { at } from '../model/time'

let n = 0
const id = () => `id${n++}`
const win = (weekday: number, s: string, e: string): StudyWindow => ({ id: id(), updatedAt: '', weekday, startTime: s, endTime: e })
const everyday = (s: string, e: string) => [0, 1, 2, 3, 4, 5, 6].map((d) => win(d, s, e))
const fixed = (date: string, s: string, e: string): Block => ({
  id: id(), updatedAt: '', kind: 'fixed', title: '学校', taskId: null, subjectId: null,
  start: at(date, s).toISOString(), end: at(date, e).toISOString(), status: 'planned', locked: true, source: 'rule',
})
const task = (p: Partial<Task>): Task => ({
  id: id(), updatedAt: '', title: '青チャート', subjectId: null, unit: { label: 'ページ', minutesPerUnit: 6 },
  totalAmount: 30, doneAmount: 0, amountPerSession: 10, priority: 3, difficulty: 3, dueDate: '2026-12-24', ...p,
})

describe('freeSlots', () => {
  it('勉強可能時間から固定予定を引く', () => {
    const s = freeSlots('2026-12-21', everyday('08:00', '18:00'), [fixed('2026-12-21', '09:00', '15:00')])
    expect(s.map((x) => [x.start.getHours(), x.end.getHours()])).toEqual([[8, 9], [15, 18]])
  })
})

describe('allocate', () => {
  it('期日までに日割りし、入りきらなければ不足を返す', () => {
    const now = at('2026-12-21', '07:00')
    const t = task({})
    const r = allocate({ now, tasks: [t], blocks: [], windows: everyday('19:00', '21:00'), settings: DEFAULT_SETTINGS, newId: id })
    expect(r.planned.reduce((s, b) => s + (b.amount ?? 0), 0)).toBe(30)
    expect(r.shortages).toEqual([])
    expect(new Set(r.planned.map((b) => b.start.slice(0, 10))).size).toBeGreaterThan(1)

    const big = task({ totalAmount: 500 })
    const r2 = allocate({ now, tasks: [big], blocks: [], windows: everyday('19:00', '20:00'), settings: DEFAULT_SETTINGS, newId: id })
    expect(r2.shortages[0].amount).toBeGreaterThan(0)
  })

  it('固定予定とは重ならない', () => {
    const now = at('2026-12-21', '07:00')
    const school = fixed('2026-12-21', '08:00', '16:00')
    const r = allocate({ now, tasks: [task({ dueDate: '2026-12-21' })], blocks: [school], windows: everyday('08:00', '18:00'), settings: DEFAULT_SETTINGS, newId: id })
    for (const b of r.planned) expect(new Date(b.start) >= new Date(school.end)).toBe(true)
  })
})

describe('diffBlocks', () => {
  it('同じ課題の予定は move として旧 id を引き継ぐ', () => {
    const a = fixed('2026-12-21', '19:00', '20:00')
    const moved = { ...a, id: 'new', start: at('2026-12-22', '19:00').toISOString() }
    const c = diffBlocks([a], [moved])
    expect(c).toHaveLength(1)
    expect(c[0].type).toBe('move')
    if (c[0].type === 'move') expect(c[0].after.id).toBe(a.id)
  })
})

describe('追加の指定', () => {
  const now = at('2026-12-21', '07:00')
  const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5)

  it('期日の時刻より後には置かない', () => {
    const t = task({ dueDate: '2026-12-21', dueTime: '13:00', totalAmount: 20 })
    const r = allocate({ now, tasks: [t], blocks: [], windows: everyday('12:00', '18:00'), settings: DEFAULT_SETTINGS, newId: id })
    for (const b of r.planned) expect(new Date(b.end) <= at('2026-12-21', '13:00')).toBe(true)
    expect(r.shortages[0].amount).toBeGreaterThan(0)
  })

  it('毎日やる課題は各日に1コマずつ', () => {
    const t = task({ daily: { minutes: 45 }, dueDate: '2026-12-23', totalAmount: 0 })
    const r = allocate({ now, tasks: [t], blocks: [], windows: everyday('19:00', '22:00'), settings: DEFAULT_SETTINGS, newId: id })
    expect(r.planned.map((b) => b.start.slice(0, 10)).length).toBe(3)
    expect(r.planned.every((b) => (new Date(b.end).getTime() - new Date(b.start).getTime()) / 60000 === 45)).toBe(true)
  })

  it('分割指定は同じ日に順番どおり置く', () => {
    const t = task({ split: [60, 60], amountPerSession: 1, totalAmount: 1, dueDate: '2026-12-21' })
    const r = allocate({ now, tasks: [t], blocks: [], windows: everyday('14:00', '18:00'), settings: DEFAULT_SETTINGS, newId: id })
    expect(r.planned.map((b) => [hm(b.start), hm(b.end)])).toEqual([['14:00', '15:00'], ['15:10', '16:10']])
    expect(r.planned[0].amount).toBe(1)
  })
})
