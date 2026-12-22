import { expect, it } from 'vitest'
import { dragTimes } from './blockEdit'

const b = { start: '2026-12-22T10:00:00.000Z', end: '2026-12-22T11:00:00.000Z' }
it('移動は10分単位で、長さを保つ', () => {
  expect(dragTimes(b, 'move', 23)).toEqual({ start: '2026-12-22T10:20:00.000Z', end: '2026-12-22T11:20:00.000Z' })
})
it('上下の端で伸縮、最短10分', () => {
  expect(dragTimes(b, 'bottom', 34).end).toBe('2026-12-22T11:30:00.000Z')
  expect(dragTimes(b, 'top', -16).start).toBe('2026-12-22T09:40:00.000Z')
  expect(dragTimes(b, 'top', 90)).toEqual({ start: '2026-12-22T10:50:00.000Z', end: b.end })
  expect(dragTimes(b, 'bottom', -90).end).toBe('2026-12-22T10:10:00.000Z')
})
