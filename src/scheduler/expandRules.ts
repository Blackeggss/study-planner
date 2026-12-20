import type { Block, FixedRule } from '../model/types'
import { addDays, at } from '../model/time'

/** date が rule の対象日か */
export function ruleAppliesOn(rule: FixedRule, date: string): boolean {
  if (rule.deleted) return false
  if (rule.validFrom && date < rule.validFrom) return false
  if (rule.validUntil && date > rule.validUntil) return false
  if (rule.exceptDates?.includes(date)) return false
  if (!rule.weekdays.includes(at(date, '00:00').getDay())) return false
  if (rule.everyNWeeks && rule.everyNWeeks > 1) {
    const anchor = mondayOf(rule.anchorDate ?? rule.validFrom ?? date)
    const weeks = Math.round((Date.UTC(...ymd(mondayOf(date))) - Date.UTC(...ymd(anchor))) / (7 * 86400000))
    if (((weeks % rule.everyNWeeks) + rule.everyNWeeks) % rule.everyNWeeks !== 0) return false
  }
  return true
}

/**
 * 固定予定ルールを from〜to の日ごとの Block に展開する。
 * 既に同じルール・同じ日の Block があれば作らない（手で動かした・消した展開分を復活させないため、削除済みも「ある」とみなす）。
 * id は `rule:<ruleId>:<日付>` で決まるので、PC と iPhone が別々に展開しても重複しない。
 */
export function expandRules(rules: FixedRule[], from: string, to: string, existing: Block[], now = new Date()): Block[] {
  const have = new Set(existing.map((b) => b.id))
  const out: Block[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) {
    for (const r of rules) {
      if (!ruleAppliesOn(r, date)) continue
      const id = `rule:${r.id}:${date}`
      if (have.has(id)) continue
      const start = at(date, r.startTime)
      const end = at(date, r.endTime)
      if (end <= start) end.setDate(end.getDate() + 1)
      const study = r.kind === 'study'
      out.push({
        id,
        updatedAt: now.toISOString(),
        kind: study ? 'study' : 'fixed',
        title: r.title,
        taskId: r.taskId ?? null,
        subjectId: r.subjectId ?? null,
        start: start.toISOString(),
        end: end.toISOString(),
        status: 'planned',
        locked: true,
        source: 'rule',
        ruleId: r.id,
      })
    }
  }
  return out
}

const ymd = (d: string): [number, number, number] => {
  const [y, m, dd] = d.split('-').map(Number)
  return [y, m - 1, dd]
}
/** その週の月曜 */
function mondayOf(date: string): string {
  const wd = at(date, '00:00').getDay()
  return addDays(date, -((wd + 6) % 7))
}
