import { useState } from 'react'
import { db } from '../db/db'
import { nowIso } from '../model/id'
import { at, dateKey } from '../model/time'
import type { Block } from '../model/types'
import { deleteBlock, toggleDone } from './blockEdit'
import { useSubjects } from './hooks'
import { isDone } from './TodoList'

const toHm = (iso: string) => new Date(iso).toTimeString().slice(0, 5)

/** 予定の追加・編集シート（PC は中央、iPhone は下から） */
export function BlockEditor({
  block,
  isNew,
  onClose,
  onDeleted,
}: {
  block: Block
  isNew: boolean
  onClose: () => void
  onDeleted: (b: Block) => void
}) {
  const subjects = useSubjects()
  const [title, setTitle] = useState(block.title)
  const [subjectId, setSubjectId] = useState(block.subjectId ?? '')
  const [kind, setKind] = useState(block.kind === 'fixed' ? 'fixed' : 'study')
  const [start, setStart] = useState(toHm(block.start))
  const [end, setEnd] = useState(toHm(block.end))
  const day = dateKey(new Date(block.start))
  const done = isDone(block)

  const save = async () => {
    const s = at(day, start)
    const e = at(day, end)
    if (e <= s) e.setDate(e.getDate() + 1) // 日をまたぐ
    const next: Block = {
      ...block,
      title: title.trim() || (kind === 'fixed' ? '予定' : '勉強'),
      subjectId: subjectId || null,
      kind: kind as Block['kind'],
      start: s.toISOString(),
      end: e.toISOString(),
      locked: true,
      updatedAt: nowIso(),
    }
    await db.blocks.put(next)
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <h2>{isNew ? '予定を追加' : '予定を編集'}</h2>
        <label>
          題名
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={isNew} placeholder="例: 青チャート 例題20〜25" />
        </label>
        <div className="sheet-row">
          <label>
            開始
            <input type="time" step={600} value={start} onChange={(e) => setStart(e.target.value)} required />
          </label>
          <label>
            終了
            <input type="time" step={600} value={end} onChange={(e) => setEnd(e.target.value)} required />
          </label>
        </div>
        <div className="sheet-row">
          <label>
            種類
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="study">勉強</option>
              <option value="fixed">固定の予定（記録に数えない）</option>
            </select>
          </label>
          <label>
            教科
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">なし</option>
              {[...subjects.values()].map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!isNew && (
          <label className="sheet-check">
            <input
              type="checkbox"
              checked={done}
              onChange={() => {
                void toggleDone(block, done)
                onClose()
              }}
            />
            やった
          </label>
        )}
        <div className="sheet-actions">
          {!isNew && (
            <button
              type="button"
              className="danger"
              onClick={async () => {
                await deleteBlock(block)
                onDeleted(block)
                onClose()
              }}
            >
              削除
            </button>
          )}
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            キャンセル
          </button>
          <button className="primary">{isNew ? '追加' : '保存'}</button>
        </div>
      </form>
    </div>
  )
}
