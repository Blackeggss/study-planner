import type { BaseRecord, Snapshot } from '../model/types'

/** レコード単位で updatedAt が新しい方を採用（削除も墓石として同じ規則で伝わる） */
export function mergeRecords<T extends BaseRecord>(a: T[], b: T[]): T[] {
  const m = new Map<string, T>()
  for (const r of [...a, ...b]) {
    const cur = m.get(r.id)
    if (!cur || r.updatedAt > cur.updatedAt) m.set(r.id, r)
  }
  return [...m.values()]
}

export function mergeSnapshots(local: Snapshot, remote: Snapshot): Snapshot {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    subjects: mergeRecords(local.subjects, remote.subjects),
    tasks: mergeRecords(local.tasks, remote.tasks),
    blocks: mergeRecords(local.blocks, remote.blocks),
    fixedRules: mergeRecords(local.fixedRules, remote.fixedRules),
    studyWindows: mergeRecords(local.studyWindows, remote.studyWindows),
    timers: mergeRecords(local.timers ?? [], remote.timers ?? []),
    settings: local.settings.updatedAt >= remote.settings.updatedAt ? local.settings : remote.settings,
  }
}
