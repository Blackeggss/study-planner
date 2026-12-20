import { db } from './db'
import { DEFAULT_SETTINGS, type Subject } from '../model/types'

/** 初回起動時の教科（共通テスト・理系）。名前や色は後から変更できる */
const SUBJECTS: [string, number][] = [
  ['英語', 1],
  ['数学ⅠA', 2],
  ['数学ⅡBC', 3],
  ['物理', 4],
  ['化学', 5],
  ['国語', 6],
  ['地理', 7],
  ['情報Ⅰ', 8],
]

export async function seedIfEmpty() {
  if ((await db.subjects.count()) > 0) return
  const t = new Date(0).toISOString()
  const subjects: Subject[] = SUBJECTS.map(([name, n], i) => ({ id: `subj-${n}`, updatedAt: t, name, color: `var(--subj-${n})`, order: i }))
  await db.subjects.bulkPut(subjects)
  await db.settings.put(DEFAULT_SETTINGS)
}
