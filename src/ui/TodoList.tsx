import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { nowIso } from '../model/id'
import { addDays, at, minutesBetween } from '../model/time'
import type { Block } from '../model/types'
import { toggleDone } from './blockEdit'
import { fmtMin, hm, NO_SUBJECT_COLOR, useSubjects, useTasks } from './hooks'

/** 時刻が過ぎた予定は「やった」扱い。完了マークを外すと skipped */
export const isDone = (b: Block, now = new Date()) => b.status === 'done' || (b.status === 'planned' && new Date(b.end) <= now)
export const blockMinutes = (b: Block) => b.actualMinutes ?? minutesBetween(new Date(b.start), new Date(b.end))

/** 選んだ日のやること。教科ごとにまとめ、合計時間と残り時間を出す */
export function TodoList({ date }: { date: string }) {
  const subjects = useSubjects()
  const tasks = useTasks()
  const from = at(date, '00:00').toISOString()
  const to = at(addDays(date, 1), '00:00').toISOString()
  const blocks =
    useLiveQuery(
      () => db.blocks.where('start').between(from, to, true, false).filter((b) => !b.deleted).sortBy('start'),
      [from, to],
    ) ?? []
  const now = new Date()
  const study = blocks.filter((b) => b.kind !== 'fixed')
  const fixed = blocks.filter((b) => b.kind === 'fixed')

  // 教科ごとにまとめる（教科の並び順どおり、教科なしは最後）
  const groups = new Map<string | null, Block[]>()
  for (const b of study) groups.set(b.subjectId, [...(groups.get(b.subjectId) ?? []), b])
  const order = [...groups.keys()].sort((a, b) => (a ? (subjects.get(a)?.order ?? 99) : 100) - (b ? (subjects.get(b)?.order ?? 99) : 100))

  const total = study.reduce((s, b) => s + blockMinutes(b), 0)
  // 残り = まだ完了していない予定（チェックを外した予定も残りに戻す）。実績分ではなく予定の長さで数える
  const left = study.filter((b) => !isDone(b, now)).reduce((s, b) => s + minutesBetween(new Date(b.start), new Date(b.end)), 0)

  const toggle = (b: Block) => toggleDone(b, isDone(b, now))
  const setActual = (b: Block, v: string) => {
    const n = Number(v)
    void db.blocks.update(b.id, { actualMinutes: v === '' || isNaN(n) ? undefined : n, updatedAt: nowIso() })
  }

  return (
    <div className="todo">
      <div className="todo-summary">
        <div>
          <span className="muted">予定</span> <strong>{fmtMin(total)}</strong>
        </div>
        <div>
          <span className="muted">残り</span> <strong>{fmtMin(left)}</strong>
        </div>
      </div>
      {study.length === 0 && <p className="muted">この日の勉強予定はありません</p>}
      {order.map((sid) => {
        const list = groups.get(sid)!
        const subj = sid ? subjects.get(sid) : undefined
        const sum = list.reduce((s, b) => s + blockMinutes(b), 0)
        return (
          <section key={sid ?? 'none'} className="todo-group">
            <h3 className="todo-subject">
              <span className="swatch" style={{ background: subj?.color ?? NO_SUBJECT_COLOR }} />
              {subj?.name ?? 'その他'}
              <span className="muted">{fmtMin(sum)}</span>
            </h3>
            <ul>
              {list.map((b) => {
                const done = isDone(b, now)
                const t = b.taskId ? tasks.get(b.taskId) : undefined
                return (
                  <li key={b.id} className={`todo-item${done ? ' done' : ''}${b.status === 'skipped' ? ' skipped' : ''}`}>
                    <label>
                      <input type="checkbox" checked={done} onChange={() => toggle(b)} />
                      <span className="todo-time">{hm(b.start)}</span>
                      <span className="todo-title">
                        {b.title}
                        {b.carriedFrom && <span className="muted">（繰り越し）</span>}
                        {b.amount && t ? <span className="muted"> {b.amount}{t.unit.label}</span> : null}
                      </span>
                    </label>
                    {done ? (
                      <input
                        className="todo-actual"
                        type="number"
                        min={0}
                        step={5}
                        defaultValue={blockMinutes(b)}
                        onBlur={(e) => setActual(b, e.target.value)}
                        title="実際にやった時間（分）"
                        aria-label="実際にやった時間（分）"
                      />
                    ) : (
                      <span className="todo-min">{fmtMin(blockMinutes(b))}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {fixed.length > 0 && (
        <details className="todo-fixed">
          <summary>固定の予定 {fixed.length}件</summary>
          <ul>
            {fixed.map((b) => (
              <li key={b.id}>
                {hm(b.start)}〜{hm(b.end)} {b.title}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
