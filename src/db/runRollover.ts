import { db } from './db'
import { DEFAULT_SETTINGS } from '../model/types'
import { rollover } from '../scheduler/rollover'

/** 起動時・同期後・日付が変わったときに、やらなかった予定を繰り越す */
export async function runRollover(now = new Date()) {
  const blocks = await db.blocks.toArray()
  const windows = (await db.studyWindows.toArray()).filter((w) => !w.deleted)
  const settings = (await db.settings.get('settings')) ?? DEFAULT_SETTINGS
  const { originals, created } = rollover(blocks, windows, now, settings.breakMinutes)
  if (created.length) await db.blocks.bulkPut([...originals, ...created])
  return created.length
}
