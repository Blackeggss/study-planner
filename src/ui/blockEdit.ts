import { db } from '../db/db'
import { newId, nowIso } from '../model/id'
import type { Block } from '../model/types'

export type DragMode = 'move' | 'top' | 'bottom'
export const SNAP_MIN = 10
const MIN_DURATION = 10

const snap = (t: number) => Math.round(t / (SNAP_MIN * 60000)) * SNAP_MIN * 60000

/**
 * ドラッグ量（分）から新しい開始・終了を出す。時刻は10分単位にそろえる。
 * move = 全体を動かす、top = 開始だけ、bottom = 終了だけ（最短10分）
 */
export function dragTimes(b: Pick<Block, 'start' | 'end'>, mode: DragMode, deltaMin: number): { start: string; end: string } {
  const s = new Date(b.start).getTime()
  const e = new Date(b.end).getTime()
  const d = deltaMin * 60000
  let ns = s
  let ne = e
  if (mode === 'move') {
    ns = snap(s + d)
    ne = ns + (e - s)
  } else if (mode === 'top') {
    ns = Math.min(snap(s + d), e - MIN_DURATION * 60000)
  } else {
    ne = Math.max(snap(e + d), s + MIN_DURATION * 60000)
  }
  return { start: new Date(ns).toISOString(), end: new Date(ne).toISOString() }
}

/** 手で動かした・編集した予定は自動分散で動かさない（locked） */
export const saveBlockTimes = (id: string, t: { start: string; end: string }) =>
  db.blocks.update(id, { ...t, locked: true, updatedAt: nowIso() })

/** 完了チェックの切り替え（時刻が過ぎた予定は完了扱いなので、外すと skipped） */
export const toggleDone = (b: Block, done: boolean) =>
  db.blocks.update(b.id, { status: done ? 'skipped' : 'done', updatedAt: nowIso() })

export const deleteBlock = (b: Block) => db.blocks.update(b.id, { deleted: true, updatedAt: nowIso() })
export const restoreBlock = (b: Block) => db.blocks.update(b.id, { deleted: false, updatedAt: nowIso() })

export function newBlockDraft(start: Date, minutes = 60): Block {
  const s = new Date(snap(start.getTime()))
  return {
    id: newId(),
    updatedAt: nowIso(),
    kind: 'study',
    title: '',
    taskId: null,
    subjectId: null,
    start: s.toISOString(),
    end: new Date(s.getTime() + minutes * 60000).toISOString(),
    status: 'planned',
    locked: true,
    source: 'manual',
  }
}
