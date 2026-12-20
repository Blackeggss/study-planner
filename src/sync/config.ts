import type { GitHubConfig } from './github'

const KEY = 'study-planner:github'

/** 同期設定はこの端末の localStorage にだけ保存する（同期データには入れない） */
export function loadConfig(): GitHubConfig | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as GitHubConfig | null
    return c?.token ? c : null
  } catch {
    return null
  }
}

export function saveConfig(c: GitHubConfig | null) {
  if (c) localStorage.setItem(KEY, JSON.stringify(c))
  else localStorage.removeItem(KEY)
}

export const DEFAULT_REPO = { owner: 'Blackeggss', repo: 'study-planner-data' }
