import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { Stopwatch } from '../timer/useStopwatch'
import { fmtMin, hm, NO_SUBJECT_COLOR, useSubjects } from './hooks'
import { fmt } from './Stopwatch'

/** 計測中に上部へ出す帯: 測っている教材・経過時間・終了予定（あと何分 / 何分超過） */
export function NowPlaying({ sw }: { sw: Stopwatch }) {
  const subjects = useSubjects()
  const target = sw.run?.target
  const block = useLiveQuery(async () => (target?.blockId ? db.blocks.get(target.blockId) : undefined), [target?.blockId])
  if (!sw.run || !target) return <div aria-hidden />

  const color = (target.subjectId && subjects.get(target.subjectId)?.color) || NO_SUBJECT_COLOR
  const subject = target.subjectId ? subjects.get(target.subjectId)?.name : undefined
  let endText = '終了予定なし'
  let over = false
  if (block && !block.deleted) {
    const left = (new Date(block.end).getTime() - Date.now()) / 60000
    over = left < 0
    endText = over ? `終了予定 ${hm(block.end)}（${fmtMin(-left)}超過）` : `終了予定 ${hm(block.end)}（あと${fmtMin(Math.ceil(left))}）`
  }

  return (
    <div className="now-playing" style={{ ['--c' as string]: color }} role="status">
      <div className="np-main">
        <div className="np-label">
          {sw.paused ? '一時停止中' : '計測中'}
          {subject && <span> · {subject}</span>}
        </div>
        <div className="np-title">{target.title}</div>
      </div>
      <div className="np-side">
        <div className={`np-elapsed${sw.paused ? ' paused' : ''}`}>{fmt(sw.elapsedMs)}</div>
        <div className={`np-end${over ? ' over' : ''}`}>{endText}</div>
      </div>
    </div>
  )
}
