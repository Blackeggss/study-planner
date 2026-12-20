import { db } from './db'
import { DEFAULT_SETTINGS, type Snapshot } from '../model/types'

export async function exportSnapshot(): Promise<Snapshot> {
  const [subjects, tasks, blocks, fixedRules, studyWindows, settings] = await Promise.all([
    db.subjects.toArray(),
    db.tasks.toArray(),
    db.blocks.toArray(),
    db.fixedRules.toArray(),
    db.studyWindows.toArray(),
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
    settings: settings ?? DEFAULT_SETTINGS,
  }
}

export async function importSnapshot(s: Snapshot): Promise<void> {
  await db.transaction('rw', [db.subjects, db.tasks, db.blocks, db.fixedRules, db.studyWindows, db.settings], async () => {
    await Promise.all([
      db.subjects.bulkPut(s.subjects),
      db.tasks.bulkPut(s.tasks),
      db.blocks.bulkPut(s.blocks),
      db.fixedRules.bulkPut(s.fixedRules),
      db.studyWindows.bulkPut(s.studyWindows),
      db.settings.put(s.settings),
    ])
  })
}
