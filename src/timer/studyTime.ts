import type { Block, TimerSession } from '../model/types'
import { subtract, type Interval } from '../scheduler/freeSlots'

export interface StudyInterval extends Interval {
  title: string
  subjectId: string | null
  taskId: string | null
  source: 'timer' | 'schedule'
}

/** 記録に数える予定（固定・スキップ・削除・まだ来ていない時間は数えない） */
const countable = (b: Block) => !b.deleted && b.status !== 'skipped' && (b.kind === 'study' || b.kind === 'review')

/**
 * 実際に勉強した区間を出す。
 * - ストップウォッチの区間はそのまま採用（最優先）
 * - 予定は「時刻が過ぎた部分」から「ストップウォッチで計っていた時間」を引いた残りを採用
 * - actualMinutes が手入力されている予定は、開始からその分だけとみなす
 */
export function studyIntervals(blocks: Block[], timers: TimerSession[], now: Date): StudyInterval[] {
  const timerIntervals: StudyInterval[] = timers
    .filter((t) => !t.deleted)
    .map((t) => ({
      start: new Date(t.start),
      end: t.end ? new Date(t.end) : now,
      title: t.title,
      subjectId: t.subjectId,
      taskId: t.taskId,
      source: 'timer' as const,
    }))

  const fromSchedule: StudyInterval[] = []
  for (const b of blocks.filter(countable)) {
    const start = new Date(b.start)
    let end = b.actualMinutes != null ? new Date(start.getTime() + b.actualMinutes * 60000) : new Date(b.end)
    if (end > now) end = now
    if (end <= start) continue
    for (const part of subtract([{ start, end }], timerIntervals)) {
      fromSchedule.push({ ...part, title: b.title, subjectId: b.subjectId, taskId: b.taskId, source: 'schedule' })
    }
  }
  return [...timerIntervals, ...fromSchedule].sort((a, b) => a.start.getTime() - b.start.getTime())
}

/** 教科ごとの合計分 */
export function minutesBySubject(intervals: StudyInterval[]): Map<string | null, number> {
  const m = new Map<string | null, number>()
  for (const i of intervals) m.set(i.subjectId, (m.get(i.subjectId) ?? 0) + (i.end.getTime() - i.start.getTime()) / 60000)
  return m
}
