import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { addDays, at, minutesBetween } from '../model/time'
import type { Block } from '../model/types'

/**
 * 当日 0:00〜24:00 + 翌日の先頭3時間を、日付の境界が分かる形でつなげて表示。
 * TODO: 上端でさらにスクロール→前日、下端→翌日に切り替える（IntersectionObserver で番兵を監視）
 * TODO: ドラッグで移動（移動した Block は locked=true にする）
 */
export function Timeline({ date }: { date: string }) {
  const next = addDays(date, 1)
  const from = at(date, '00:00').toISOString()
  const to = at(next, '03:00').toISOString()
  const blocks = useLiveQuery(() => db.blocks.where('start').between(from, to).filter((b) => !b.deleted).toArray(), [from, to]) ?? []

  return (
    <div className="timeline">
      <DayPart date={date} hours={24} blocks={blocks} />
      <DayPart date={next} hours={3} blocks={blocks} next />
    </div>
  )
}

function DayPart({ date, hours, blocks, next }: { date: string; hours: number; blocks: Block[]; next?: boolean }) {
  const start = at(date, '00:00')
  const end = new Date(start.getTime() + hours * 3600000)
  const mine = blocks.filter((b) => new Date(b.start) >= start && new Date(b.start) < end)
  const now = new Date()
  const d = start
  const label = `${d.getMonth() + 1}/${d.getDate()}（${'日月火水木金土'[d.getDay()]}）`
  return (
    <div className={`day${next ? ' next' : ''}`}>
      <div className="day-label">{label}</div>
      <div style={{ position: 'relative', height: `calc(${hours * 60} * var(--ppm))` }}>
        {Array.from({ length: hours }, (_, h) => (
          <div key={h} className="hour" style={{ top: `calc(${h * 60} * var(--ppm))` }}>
            {h}:00
          </div>
        ))}
        {now >= start && now < end && <div className="now-line" style={{ top: `calc(${minutesBetween(start, now)} * var(--ppm))` }} />}
        {mine.map((b) => (
          <div
            key={b.id}
            className={`block ${b.kind}${b.status === 'done' ? ' done' : ''}`}
            style={{
              top: `calc(${minutesBetween(start, new Date(b.start))} * var(--ppm))`,
              height: `calc(${minutesBetween(new Date(b.start), new Date(b.end))} * var(--ppm))`,
            }}
          >
            {b.title}
          </div>
        ))}
      </div>
    </div>
  )
}
