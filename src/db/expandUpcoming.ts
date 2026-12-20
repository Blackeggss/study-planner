import { db } from './db'
import { addDays, dateKey } from '../model/time'
import { expandRules } from '../scheduler/expandRules'

/** 起動時・同期後に、固定予定ルールを今日から2週間先まで日ごとの予定に展開する */
export async function expandUpcoming(days = 14) {
  const from = dateKey(new Date())
  const to = addDays(from, days)
  const rules = await db.fixedRules.toArray()
  const existing = await db.blocks.filter((b) => b.source === 'rule').toArray()
  const added = expandRules(rules, from, to, existing)
  if (added.length) await db.blocks.bulkPut(added)
}
