import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { Subject, Task } from '../model/types'

export function useSubjects(): Map<string, Subject> {
  const list = useLiveQuery(() => db.subjects.filter((s) => !s.deleted).sortBy('order'), []) ?? []
  return new Map(list.map((s) => [s.id, s]))
}

export function useTasks(): Map<string, Task> {
  const list = useLiveQuery(() => db.tasks.filter((t) => !t.deleted).toArray(), []) ?? []
  return new Map(list.map((t) => [t.id, t]))
}

export const NO_SUBJECT_COLOR = 'var(--muted)'
export const WD = '日月火水木金土'
export const dayLabel = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}（${WD[d.getDay()]}）`
export const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5)
export const fmtMin = (m: number) => {
  const r = Math.round(m)
  return r >= 60 ? `${Math.floor(r / 60)}時間${r % 60 ? `${r % 60}分` : ''}` : `${r}分`
}
