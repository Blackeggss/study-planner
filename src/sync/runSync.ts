import { exportSnapshot, importSnapshot } from '../db/snapshot'
import { expandUpcoming } from '../db/expandUpcoming'
import { runRollover } from '../db/runRollover'
import { db } from '../db/db'
import { listProposals, syncState, type GitHubConfig } from './github'

export type ProposalEntry = Awaited<ReturnType<typeof listProposals>>[number]

/** 同期1回分: 端末の状態を上げてマージ結果を取り込み、提案一覧を取ってくる */
export async function runSync(cfg: GitHubConfig): Promise<ProposalEntry[]> {
  const merged = await syncState(cfg, await exportSnapshot())
  await importSnapshot(merged)
  await expandUpcoming()
  await runRollover()
  await db.meta.put({ key: 'lastSyncedAt', value: new Date().toISOString() })
  return listProposals(cfg)
}
