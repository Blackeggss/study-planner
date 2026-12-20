import { db } from '../db/db'
import type { Block } from '../model/types'
import type { Proposal } from './types'
import { normalizeTimes } from '../model/time'
import { diffBlocks, type Change } from '../scheduler/diff'

/** 提案を今の DB と比べたプレビュー差分 */
export async function previewProposal(raw: Proposal): Promise<Change[]> {
  const p = normalizeProposal(raw)
  const ids = [...(p.upsert.blocks ?? []).map((b) => b.id), ...(p.removeBlockIds ?? [])]
  const before = (await db.blocks.bulkGet(ids)).filter((b): b is Block => !!b && !b.deleted)
  const after = [
    ...(p.upsert.blocks ?? []),
    ...before.filter((b) => !(p.removeBlockIds ?? []).includes(b.id) && !(p.upsert.blocks ?? []).some((x) => x.id === b.id)),
  ]
  return diffBlocks(before, after)
}

/** ワンタップ反映 */
export async function applyProposal(raw: Proposal): Promise<void> {
  const p = normalizeProposal(raw)
  const now = new Date().toISOString()
  const touch = <T extends { updatedAt: string }>(xs: T[] = []) => xs.map((x) => ({ ...x, updatedAt: now }))
  await db.transaction('rw', [db.subjects, db.tasks, db.blocks, db.fixedRules, db.studyWindows], async () => {
    await db.subjects.bulkPut(touch(p.upsert.subjects))
    await db.tasks.bulkPut(touch(p.upsert.tasks))
    await db.fixedRules.bulkPut(touch(p.upsert.fixedRules))
    if (p.upsert.studyWindows?.length) {
      // 提案に出てきた曜日の時間帯は丸ごと置き換える
      const days = new Set(p.upsert.studyWindows.map((w) => w.weekday))
      const old = await db.studyWindows.filter((w) => days.has(w.weekday) && !w.deleted).toArray()
      await db.studyWindows.bulkPut(old.map((w) => ({ ...w, deleted: true, updatedAt: now })))
      await db.studyWindows.bulkPut(touch(p.upsert.studyWindows))
    }
    await db.blocks.bulkPut(touch(p.upsert.blocks))
    for (const id of p.removeBlockIds ?? []) await db.blocks.update(id, { deleted: true, updatedAt: now })
  })
}

/** 提案の予定の時刻をアプリの形式（UTC の ISO）にそろえる */
export function normalizeProposal(p: Proposal): Proposal {
  return { ...p, upsert: { ...p.upsert, blocks: p.upsert.blocks?.map(normalizeTimes) } }
}
