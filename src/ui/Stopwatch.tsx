import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { at, dateKey } from '../model/time'
import { currentOrNextBlock, targetOf, useStopwatch, type TimerTarget } from '../timer/useStopwatch'

const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${Math.floor(s / 3600)}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`
}

/** 上部バーのストップウォッチ。開始時は今の予定（なければ次の予定）の題名で始まり、途中で切り替えられる */
export function Stopwatch() {
  const { running, elapsedMs, start, stop, switchTo } = useStopwatch()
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

  const onStart = async () => {
    const b = await currentOrNextBlock()
    await start(b ? targetOf(b) : { title: '自習', blockId: null, taskId: null, subjectId: null })
  }

  const onSwitch = async (value: string) => {
    let target: TimerTarget | undefined
    if (value === '__other') {
      const title = prompt('題名')?.trim()
      if (!title) return
      target = { title, blockId: null, taskId: null, subjectId: null }
    } else {
      const b = choices.find((x) => x.id === value)
      if (b) target = targetOf(b)
    }
    if (target) await switchTo(target)
  }

  if (!running) {
    return (
      <button className="primary" onClick={onStart}>
        計測開始
      </button>
    )
  }
  return (
    <div className="stopwatch">
      <select value={running.blockId ?? '__current'} onChange={(e) => onSwitch(e.target.value)} aria-label="計測中の題名">
        {!running.blockId && <option value="__current">{running.title}</option>}
        {choices.map((b) => (
          <option key={b.id} value={b.id}>
            {new Date(b.start).toTimeString().slice(0, 5)} {b.title}
          </option>
        ))}
        <option value="__other">その他（題名を入力）</option>
      </select>
      <span className="elapsed">{fmt(elapsedMs)}</span>
      <button onClick={stop}>停止</button>
    </div>
  )
}
