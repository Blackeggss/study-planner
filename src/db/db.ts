import Dexie, { type Table } from 'dexie'
import { normalizeTimes } from '../model/time'
import type { Block, FixedRule, Settings, StudyWindow, Subject, Task, TimerSession } from '../model/types'

/** 端末内の正本（オフラインでも全部ここで動く） */
export class StudyDB extends Dexie {
  subjects!: Table<Subject, string>
  tasks!: Table<Task, string>
  blocks!: Table<Block, string>
  fixedRules!: Table<FixedRule, string>
  studyWindows!: Table<StudyWindow, string>
  timers!: Table<TimerSession, string>
  settings!: Table<Settings, string>
  /** 同期の状態（最後に取り込んだ GitHub 上のファイル sha など） */
  meta!: Table<{ key: string; value: unknown }, string>

  constructor() {
    super('study-planner')
    this.version(1).stores({
      subjects: 'id, updatedAt',
      tasks: 'id, dueDate, subjectId, updatedAt',
      blocks: 'id, start, taskId, status, updatedAt',
      fixedRules: 'id, updatedAt',
      studyWindows: 'id, weekday, updatedAt',
      settings: 'id',
      meta: 'key',
    })
    this.version(2).stores({ timers: 'id, start, end, blockId, updatedAt' })
    // 時刻を UTC の ISO 形式にそろえる（'+09:00' 付きのデータが混ざっていたため）
    this.version(3).upgrade(async (tx) => {
      await tx.table('blocks').toCollection().modify((b: Block) => Object.assign(b, normalizeTimes(b)))
      await tx.table('timers').toCollection().modify((t: TimerSession) => Object.assign(t, normalizeTimes(t)))
    })
  }
}

export const db = new StudyDB()
