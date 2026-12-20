import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { addDays, at, dateKey } from '../model/time'
import { studyIntervals } from '../timer/studyTime'
import { bucketize } from '../timer/buckets'
import { fmtMin, NO_SUBJECT_COLOR, useSubjects, WD } from './hooks'
import { blockMinutes } from './TodoList'

type Period = 'day' | 'week' | 'month' | 'all'
const PERIODS: [Period, string][] = [
  ['day', 'この日'],
  ['week', '7日'],
  ['month', '30日'],
  ['all', '全期間'],
]

/** 記録: 教科の割合・この日の時間帯・日ごとの推移。勉強していなくても 0分 で表示する */
export function Records({ date }: { date: string }) {
  const subjects = useSubjects()
  const [period, setPeriod] = useState<Period>('week')
  const blocks = useLiveQuery(() => db.blocks.filter((b) => !b.deleted).toArray(), []) ?? []
  const timers = useLiveQuery(() => db.timers.filter((t) => !t.deleted).toArray(), []) ?? []
  const now = new Date()
  const intervals = studyIntervals(blocks, timers, now)

  const dayEnd = at(addDays(date, 1), '00:00')
  const periodStart =
    period === 'day'
      ? at(date, '00:00')
      : period === 'week'
        ? at(addDays(date, -6), '00:00')
        : period === 'month'
          ? at(addDays(date, -29), '00:00')
          : new Date(Math.min(at(date, '00:00').getTime(), ...intervals.map((i) => i.start.getTime())))
  const [share] = bucketize(intervals, [periodStart, dayEnd])
  const total = [...share.values()].reduce((a, b) => a + b, 0)

  // この日の予定（教科ごと）
  const planned = new Map<string | null, number>()
  for (const b of blocks) {
    if (b.kind === 'fixed' || b.status === 'skipped') continue
    if (dateKey(new Date(b.start)) !== date) continue
    planned.set(b.subjectId, (planned.get(b.subjectId) ?? 0) + blockMinutes(b))
  }

  const subjectList = [...subjects.values()]
  const rows = [
    ...subjectList.map((s) => ({ id: s.id as string | null, name: s.name, color: s.color })),
    ...(share.has(null) || planned.has(null) ? [{ id: null, name: 'その他', color: NO_SUBJECT_COLOR }] : []),
  ]
  const maxRow = Math.max(1, ...rows.map((r) => Math.max(share.get(r.id) ?? 0, period === 'day' ? (planned.get(r.id) ?? 0) : 0)))

  // この日の時間帯（1時間ごと）
  const hourEdges = Array.from({ length: 25 }, (_, h) => new Date(at(date, '00:00').getTime() + h * 3600000))
  const hours = bucketize(intervals, hourEdges)
  const dayTotal = hours.reduce((s, m) => s + [...m.values()].reduce((a, b) => a + b, 0), 0)

  // 日ごとの推移（14日）
  const days = Array.from({ length: 14 }, (_, i) => addDays(date, i - 13))
  const dayEdges = [...days.map((d) => at(d, '00:00')), dayEnd]
  const daily = bucketize(intervals, dayEdges)
  const maxDaily = Math.max(60, ...daily.map((m) => [...m.values()].reduce((a, b) => a + b, 0)))

  return (
    <div className="records">
      <section className="rec-section">
        <div className="rec-head">
          <h3>教科ごとの勉強時間</h3>
          <div className="seg">
            {PERIODS.map(([p, l]) => (
              <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="rec-total">
          合計 <strong>{fmtMin(total)}</strong>
          {period === 'day' && <span className="muted">（予定 {fmtMin([...planned.values()].reduce((a, b) => a + b, 0))}）</span>}
        </div>
        {/* 割合の帯（0分のときは空の帯） */}
        <div className="share-bar" role="img" aria-label="教科の割合">
          {total > 0 &&
            rows
              .filter((r) => (share.get(r.id) ?? 0) > 0)
              .map((r) => (
                <span
                  key={r.id ?? 'none'}
                  className="share-seg"
                  style={{ flexGrow: share.get(r.id) ?? 0, background: r.color }}
                  data-tip={`${r.name} ${fmtMin(share.get(r.id) ?? 0)}（${Math.round(((share.get(r.id) ?? 0) / total) * 100)}%）`}
                />
              ))}
        </div>
        <table className="subj-table">
          <tbody>
            {rows.map((r) => {
              const v = share.get(r.id) ?? 0
              const p = planned.get(r.id) ?? 0
              return (
                <tr key={r.id ?? 'none'}>
                  <th>
                    <span className="swatch" style={{ background: r.color }} />
                    {r.name}
                  </th>
                  <td className="subj-bar-cell">
                    <div className="subj-track" data-tip={`${r.name}\n実績 ${fmtMin(v)}${period === 'day' ? `\n予定 ${fmtMin(p)}` : ''}`}>
                      {period === 'day' && p > 0 && <span className="subj-plan" style={{ width: `${(p / maxRow) * 100}%` }} />}
                      <span className="subj-fill" style={{ width: `${(v / maxRow) * 100}%`, background: r.color }} />
                    </div>
                  </td>
                  <td className="num">{fmtMin(v)}</td>
                  <td className="num muted">{total > 0 ? `${Math.round((v / total) * 100)}%` : '0%'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {period === 'day' && <p className="legend muted">濃い帯＝実績　枠線＝この日の予定</p>}
      </section>

      <section className="rec-section">
        <div className="rec-head">
          <h3>この日の時間帯</h3>
          <span className="muted">{fmtMin(dayTotal)}</span>
        </div>
        <div className="hours-chart" role="img" aria-label="時間帯ごとの勉強時間">
          {hours.map((m, h) => {
            const sum = [...m.values()].reduce((a, b) => a + b, 0)
            return (
              <div key={h} className="hour-col" data-tip={`${h}時台 ${fmtMin(sum)}${breakdown(m, subjects)}`}>
                <div className="stack">
                  {rows
                    .filter((r) => (m.get(r.id) ?? 0) > 0)
                    .map((r) => (
                      <span key={r.id ?? 'none'} style={{ height: `${((m.get(r.id) ?? 0) / 60) * 100}%`, background: r.color }} />
                    ))}
                </div>
                {h % 3 === 0 && <span className="axis">{h}</span>}
              </div>
            )
          })}
        </div>
      </section>

      <section className="rec-section">
        <div className="rec-head">
          <h3>勉強時間の推移（14日）</h3>
        </div>
        <div className="daily-chart" role="img" aria-label="日ごとの勉強時間">
          {daily.map((m, i) => {
            const sum = [...m.values()].reduce((a, b) => a + b, 0)
            const d = at(days[i], '00:00')
            return (
              <div key={days[i]} className={`day-col${days[i] === date ? ' current' : ''}`} data-tip={`${d.getMonth() + 1}/${d.getDate()} ${fmtMin(sum)}${breakdown(m, subjects)}`}>
                <div className="stack">
                  {rows
                    .filter((r) => (m.get(r.id) ?? 0) > 0)
                    .map((r) => (
                      <span key={r.id ?? 'none'} style={{ height: `${((m.get(r.id) ?? 0) / maxDaily) * 100}%`, background: r.color }} />
                    ))}
                </div>
                <span className="axis">
                  {d.getDate()}
                  <br />
                  {WD[d.getDay()]}
                </span>
              </div>
            )
          })}
        </div>
        <p className="legend muted">目盛りの上端 = {fmtMin(maxDaily)}</p>
      </section>
    </div>
  )
}

function breakdown(m: Map<string | null, number>, subjects: ReturnType<typeof useSubjects>) {
  return [...m]
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `\n${k ? (subjects.get(k)?.name ?? '?') : 'その他'} ${fmtMin(v)}`)
    .join('')
}
