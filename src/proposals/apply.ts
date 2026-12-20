import { db } from '../db/db'
import type { Block } from '../model/types'
import type { Proposal } from './types'
import { diffBlocks, type Change } from '../scheduler/diff'

/** 提案を今の DB と比べたプレビュー差分 */
export async function previewProposal(p: Proposal): Promise<Change[]> {
  const ids = [...(p.upsert.blocks ?? []).map((b) => b.id), ...(p.removeBlockIds ?? [])]
  const before = (await db.blocks.bulkGet(ids)).filter((b): b is Block => !!b && !b.deleted)
  const after = [
    ...(p.upsert.blocks ?? []),
    ...before.filter((b) => !(p.removeBlockIds ?? []).includes(b.id) && !(p.upsert.blocks ?? []).some((x) => x.id === b.id)),
  ]
  return diffBlocks(before, after)
}

/** ワンタップ反映 */
export async function applyProposal(p: Proposal): Promise<void> {
  const now = new Date().toISOString()
  const touch = <T extends { updatedAt: string }>(xs: T[] = []) => xs.map((x) => ({ ...x, updatedAt: now }))
  await db.transaction('rw', [db.subjects, db.tasks, db.blocks, db.fixedRules], async () => {
    await db.subjects.bulkPut(touch(p.upsert.subjects))
    await db.tasks.bulkPut(touch(p.upsert.tasks))
    await db.fixedRules.bulkPut(touch(p.upsert.fixedRules))
    await db.blocks.bulkPut(touch(p.upsert.blocks))
    for (const id of p.removeBlockIds ?? []) await db.blocks.update(id, { deleted: true, updatedAt: now })
  })
}
