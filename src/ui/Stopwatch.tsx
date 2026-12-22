import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { at, dateKey } from '../model/time'
import { currentOrNextBlock, targetOf, type TimerTarget, type Stopwatch as SW } from '../timer/useStopwatch'

export const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${Math.floor(s / 3600)}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`
}
const FREE: TimerTarget = { title: '自習', blockId: null, taskId: null, subjectId: null }

/**
 * 上部バーのストップウォッチ。
 * 開始前から題名（今日の予定 or 自由入力）を選べる。初期値は今の予定、なければ次の予定。
 * 開始後は 記録・一時停止（再開）・リセット。
 */
export function Stopwatch({ sw }: { sw: SW }) {
  const today = dateKey(new Date())
  const choices =
    useLiveQuery(
      () =>
        db.blocks
          .where('start')
          .between(at(today, '00:00').toISOString(), at(today, '23:59').toISOString(), true, true)
          .filter((b) => !b.deleted && b.kind !== 'fixed')
          .sortBy('start'),
      [today],
    ) ?? []

  // 開始前に選んでいる題名
  const [pending, setPending] = useState<TimerTarget | null>(null)
  useEffect(() => {
    if (sw.run || pending) return
    void currentOrNextBlock().then((b) => setPending(b ? targetOf(b) : FREE))
  }, [sw.run, pending, choices.length])

  const target = sw.run?.target ?? pending ?? FREE

  const onSelect = (value: string) => {
    let t: TimerTarget | undefined
    if (value === '__other') {
      const title = prompt('題名')?.trim()
      if (!title) return
      t = { ...FREE, title }
    } else if (value === '__free') t = FREE
    else {
      const b = choices.find((x) => x.id === value)
      if (b) t = targetOf(b)
    }
    if (!t) return
    if (sw.run) void sw.switchTo(t)
    else setPending(t)
  }

  return (
    <div className={`stopwatch${sw.run ? ' has-run' : ''}`}>
      <select value={target.blockId ?? (target.title === FREE.title ? '__free' : '__custom')} onChange={(e) => onSelect(e.target.value)} aria-label="計測する題名">
        {!target.blockId && target.title !== FREE.title && <option value="__custom">{target.title}</option>}
        {choices.map((b) => (
          <option key={b.id} value={b.id}>
            {new Date(b.start).toTimeString().slice(0, 5)} {b.title}
          </option>
        ))}
        <option value="__free">自習（予定なし）</option>
        <option value="__other">その他（題名を入力）</option>
      </select>
      <span className={`elapsed${sw.paused ? ' paused' : ''}`}>{fmt(sw.elapsedMs)}</span>
      {!sw.run ? (
        <button className="primary" onClick={() => sw.start(target)} title="計測を始める">
          開始
        </button>
      ) : (
        <>
          <button className="primary" onClick={sw.finish} title="ここまでを記録して終了">
            記録
          </button>
          {sw.running ? (
            <button onClick={sw.pause} title="一時停止（記録は続きから）">
              一時停止
            </button>
          ) : (
            <button onClick={sw.resume} title="続きから計測">
              再開
            </button>
          )}
          <button className="danger" onClick={() => confirm('この計測を取り消しますか？') && sw.reset()} title="この計測を取り消す">
            リセット
          </button>
        </>
      )}
    </div>
  )
}
