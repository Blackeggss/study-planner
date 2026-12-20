/**
 * 無料同期: 非公開の GitHub リポジトリ（例 Blackeggss/study-planner-data）の
 * data/state.json を PC・iPhone・Claude の3者で読み書きする。
 * 認証は「そのリポジトリだけ Contents: Read/Write」の fine-grained トークンを各端末に保存。
 * 書き込みは sha 付き PUT なので、同時更新は 409 → 取り直してマージ → 再送で解決する。
 */
import type { Snapshot } from '../model/types'
import type { Proposal } from '../proposals/types'
import { mergeSnapshots } from './merge'

export interface GitHubConfig {
  owner: string
  repo: string
  token: string
  branch?: string
}

const STATE_PATH = 'data/state.json'
const PROPOSALS_DIR = 'proposals'

async function gh(cfg: GitHubConfig, path: string, init?: RequestInit) {
  const res = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${path}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cfg.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  })
  return res
}

const b64encode = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
const b64decode = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), (c) => c.charCodeAt(0)))

export async function pullState(cfg: GitHubConfig): Promise<{ snapshot: Snapshot | null; sha?: string }> {
  const res = await gh(cfg, `${STATE_PATH}?ref=${cfg.branch ?? 'main'}`)
  if (res.status === 404) return { snapshot: null }
  if (!res.ok) throw new Error(`pull failed: ${res.status}`)
  const body = await res.json()
  return { snapshot: JSON.parse(b64decode(body.content)), sha: body.sha }
}

/** 取得→マージ→書き戻し。競合したら最大3回やり直す。マージ後の状態を返す */
export async function syncState(cfg: GitHubConfig, local: Snapshot): Promise<Snapshot> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { snapshot: remote, sha } = await pullState(cfg)
    const merged = remote ? mergeSnapshots(local, remote) : local
    const res = await gh(cfg, STATE_PATH, {
      method: 'PUT',
      body: JSON.stringify({
        message: `sync ${new Date().toISOString()}`,
        content: b64encode(JSON.stringify(merged, null, 1)),
        sha,
        branch: cfg.branch ?? 'main',
      }),
    })
    if (res.ok) return merged
    if (res.status !== 409 && res.status !== 422) throw new Error(`push failed: ${res.status}`)
  }
  throw new Error('sync conflict: retry later')
}

/** Claude がチャット経由で置いた提案ファイルを一覧 */
export async function listProposals(cfg: GitHubConfig): Promise<{ proposal: Proposal; path: string; sha: string }[]> {
  const res = await gh(cfg, PROPOSALS_DIR)
  if (res.status === 404) return []
  if (!res.ok) throw new Error(`proposals failed: ${res.status}`)
  const files: { path: string; sha: string; name: string }[] = await res.json()
  const out = []
  for (const f of files.filter((x) => x.name.endsWith('.json'))) {
    const r = await gh(cfg, f.path)
    const body = await r.json()
    out.push({ proposal: JSON.parse(b64decode(body.content)) as Proposal, path: f.path, sha: f.sha })
  }
  return out
}

/** 反映・却下した提案を消す */
export async function deleteProposal(cfg: GitHubConfig, path: string, sha: string) {
  await gh(cfg, path, { method: 'DELETE', body: JSON.stringify({ message: `done ${path}`, sha, branch: cfg.branch ?? 'main' }) })
}
