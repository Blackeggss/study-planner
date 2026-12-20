import { expect, it } from 'vitest'
import { expandRules } from './expandRules'
import type { FixedRule } from '../model/types'

const rule = (p: Partial<FixedRule>): FixedRule => ({ id: 'r', updatedAt: '', title: '塾', weekdays: [1], startTime: '16:20', endTime: '21:30', ...p })

it('除外日を飛ばし、同じ日の展開は重複しない', () => {
  const r = rule({ exceptDates: ['2026-12-28'] })
  const out = expandRules([r], '2026-12-21', '2027-01-04', [])
  expect(out.map((b) => b.id)).toEqual(['rule:r:2026-12-21', 'rule:r:2027-01-04'])
  expect(expandRules([r], '2026-12-21', '2027-01-04', out)).toEqual([])
})

it('隔週（A/B週）', () => {
  const a = rule({ id: 'A', everyNWeeks: 2, anchorDate: '2026-12-21' })
  const b = rule({ id: 'B', everyNWeeks: 2, anchorDate: '2026-12-28' })
  const days = (x: FixedRule) => expandRules([x], '2026-12-21', '2027-01-11', []).map((bl) => bl.id.slice(-10))
  expect(days(a)).toEqual(['2026-12-21', '2027-01-04'])
  expect(days(b)).toEqual(['2026-12-28', '2027-01-11'])
})

it('時刻の決まった勉強は study として展開', () => {
  const out = expandRules([rule({ kind: 'study', weekdays: [0, 1, 2, 3, 4, 5, 6], startTime: '06:30', endTime: '06:40' })], '2026-12-21', '2026-12-21', [])
  expect(out[0].kind).toBe('study')
})
