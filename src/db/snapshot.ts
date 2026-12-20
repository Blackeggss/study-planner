import { db } from './db'
import { normalizeTimes } from '../model/time'
import { DEFAULT_SETTINGS, type Snapshot } from '../model/types'

export async function exportSnapshot(): Promise<Snapshot> {
  const [subjects, tasks, blocks, fixedRules, studyWindows, timers, settings] = await Promise.all([
    db.subjects.toArray(),
    db.tasks.toArray(),
    db.blocks.toArray(),
    db.fixedRules.toArray(),
    db.studyWindows.toArray(),
    db.timers.toArray(),
    db.settings.get('settings'),
  ])
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    subjects,
    tasks,
    blocks,
    fixedRules,
    studyWindows,
    timers,
    settings: settings ?? DEFAULT_SETTINGS,
  }
}

export async function importSnapshot(s: Snapshot): Promise<void> {
  await db.transaction('rw', [db.subjects, db.tasks, db.blocks, db.fixedRules, db.studyWindows, db.timers, db.settings], async () => {
    await Promise.all([
      db.subjects.bulkPut(s.subjects),
      db.tasks.bulkPut(s.tasks),
      db.blocks.bulkPut(s.blocks.map(normalizeTimes)),
      db.fixedRules.bulkPut(s.fixedRules),
      db.studyWindows.bulkPut(s.studyWindows),
      db.timers.bulkPut((s.timers ?? []).map(normalizeTimes)),
      db.settings.put(s.settings),
    ])
  })
}
