import { expect, it } from 'vitest'
import { mergeRecords } from './merge'

it('updatedAt が新しい方が勝ち、削除も伝わる', () => {
  const a = [{ id: '1', updatedAt: '2026-12-20T10:00:00Z', v: 'pc' }]
  const b = [{ id: '1', updatedAt: '2026-12-20T11:00:00Z', v: 'phone', deleted: true }, { id: '2', updatedAt: 'x', v: 'new' }]
  const m = mergeRecords<{ id: string; updatedAt: string; v: string; deleted?: boolean }>(a, b)
  expect(m.find((r) => r.id === '1')).toMatchObject({ v: 'phone', deleted: true })
  expect(m).toHaveLength(2)
})
