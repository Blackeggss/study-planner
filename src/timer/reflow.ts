import type { Block } from '../model/types'

/** 組み直しで動かさない予定: 固定・完了・スキップ・削除済み */
const immovable = (b: Block) => b.deleted || b.kind === 'fixed' || b.status !== 'planned'

/**
 * ストップウォッチが予定を超えて続いているとき、後ろの予定を順番を保ったまま後ろへずらす。
 * - busyUntil（今の時刻）より前に始まる・重なる予定を、busyUntil 以降へ
 * - 固定予定は動かさない。ずらした予定が固定予定にぶつかるなら、その固定予定の後ろへ回す
 * - 間隔は元の予定どうしの間隔を保つ（最大で休憩設定ぶん）。ずらす必要がなくなった時点で止める
 * 戻り値は動かした予定だけ（updatedAt 更新済み）。
 */
export function reflowAfter(blocks: Block[], runningBlockId: string | null, busyUntil: Date, breakMinutes = 10, now = new Date()): Block[] {
  const fixed = blocks.filter((b) => !b.deleted && b.kind === 'fixed')
  const movable = blocks
    .filter((b) => !immovable(b) && b.id !== runningBlockId && new Date(b.end) > busyUntil)
    .sort((a, b) => a.start.localeCompare(b.start))

  const moved: Block[] = []
  let cursor = busyUntil
  let prevOriginalEnd: Date | null = null

  for (const b of movable) {
    const start = new Date(b.start)
    const end = new Date(b.end)
    const duration = end.getTime() - start.getTime()
    // 元の予定どうしの間隔（休憩）を保つ。ただし休憩設定より長い空きは詰めてよい
    const gap = prevOriginalEnd ? Math.min(Math.max(0, start.getTime() - prevOriginalEnd.getTime()), breakMinutes * 60000) : 0
    let newStart = new Date(Math.max(start.getTime(), cursor.getTime() + gap))
    if (newStart.getTime() === start.getTime()) break // もう重ならない → 以降はそのまま

    // 固定予定と重なるならその後ろへ
    for (let again = true; again; ) {
      again = false
      for (const f of fixed) {
        const fs = new Date(f.start)
        const fe = new Date(f.end)
        if (newStart < fe && new Date(newStart.getTime() + duration) > fs) {
          newStart = fe
          again = true
        }
      }
    }
    const newEnd = new Date(newStart.getTime() + duration)
    moved.push({ ...b, start: newStart.toISOString(), end: newEnd.toISOString(), updatedAt: now.toISOString() })
    cursor = newEnd
    prevOriginalEnd = end
  }
  return moved
}
