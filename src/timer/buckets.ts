import type { StudyInterval } from './studyTime'

/**
 * 区間を時間の枠（1時間ごと・1日ごとなど）に切り分けて、枠×教科の分数にする。
 * edges は枠の境界（昇順）。枠 i は edges[i]〜edges[i+1]。
 */
export function bucketize(intervals: StudyInterval[], edges: Date[]): Map<string | null, number>[] {
  const out = edges.slice(0, -1).map(() => new Map<string | null, number>())
  for (const iv of intervals) {
    for (let i = 0; i < out.length; i++) {
      const s = Math.max(iv.start.getTime(), edges[i].getTime())
      const e = Math.min(iv.end.getTime(), edges[i + 1].getTime())
      if (e > s) out[i].set(iv.subjectId, (out[i].get(iv.subjectId) ?? 0) + (e - s) / 60000)
    }
  }
  return out
}
