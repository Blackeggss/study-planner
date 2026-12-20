import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { addDays, at, dateKey, minutesBetween } from '../model/time'
import type { Block } from '../model/types'
import { dayLabel, hm, NO_SUBJECT_COLOR, useSubjects } from './hooks'
import { isDone } from './TodoList'

/** 1分あたりの高さ(px)。10分 = 16px */
const PPM = 1.6
/** 端でさらにどれだけ引っぱったら日付を切り替えるか */
const WHEEL_PULL = 220
const TOUCH_PULL = 90

type Edge = 'prev' | 'next' | null

/**
 * 当日 0:00〜24:00 + 翌日の先頭3時間を、日付の境界が分かる形でつなげて表示。
 * 一番上でさらに上へスクロール → 前日、一番下でさらに下へ → 翌日。
 * TODO: ドラッグで移動（移動した Block は locked=true にする）
 */
export function Timeline({ date, onChangeDate }: { date: string; onChangeDate: (d: string) => void }) {
  const next = addDays(date, 1)
  const from = at(date, '00:00').toISOString()
  const to = at(next, '03:00').toISOString()
  const blocks = useLiveQuery(() => db.blocks.where('start').between(from, to).filter((b) => !b.deleted).toArray(), [from, to]) ?? []
  const ref = useRef<HTMLDivElement>(null)
  const pendingScroll = useRef<'top' | 'bottom' | 'now'>('now')
  const [pull, setPull] = useState<{ edge: Edge; amount: number }>({ edge: null, amount: 0 })

  // 日付が変わったときのスクロール位置（前日へ→一番下、翌日へ→一番上、それ以外→今の時刻）
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const how = pendingScroll.current
    if (how === 'top') el.scrollTop = 0
    else if (how === 'bottom') el.scrollTop = el.scrollHeight
    else {
      const now = new Date()
      const base = date === dateKey(now) ? minutesBetween(at(date, '00:00'), now) - 60 : 7 * 60
      el.scrollTop = Math.max(0, base * PPM)
    }
    pendingScroll.current = 'now'
    setPull({ edge: null, amount: 0 })
  }, [date])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const atTop = () => el.scrollTop <= 0
    const atBottom = () => el.scrollTop + el.clientHeight >= el.scrollHeight - 1
    const go = (edge: Edge) => {
      pendingScroll.current = edge === 'prev' ? 'bottom' : 'top'
      onChangeDate(addDays(date, edge === 'prev' ? -1 : 1))
    }

    let wheelPull = 0
    let wheelEdge: Edge = null
    let idle: number | undefined
    const onWheel = (e: WheelEvent) => {
      const edge: Edge = e.deltaY < 0 && atTop() ? 'prev' : e.deltaY > 0 && atBottom() ? 'next' : null
      if (!edge) {
        wheelPull = 0
        setPull({ edge: null, amount: 0 })
        return
      }
      if (edge !== wheelEdge) wheelPull = 0
      wheelEdge = edge
      wheelPull += Math.abs(e.deltaY)
      setPull({ edge, amount: Math.min(1, wheelPull / WHEEL_PULL) })
      clearTimeout(idle)
      idle = window.setTimeout(() => {
        wheelPull = 0
        setPull({ edge: null, amount: 0 })
      }, 600)
      if (wheelPull >= WHEEL_PULL) {
        wheelPull = 0
        go(edge)
      }
    }

    let startY = 0
    let touchEdge: Edge = null
    let touchPull = 0
    const onTouchStart = (e: TouchEvent) => {
      startY = e.touches[0].clientY
      touchEdge = atTop() ? 'prev' : atBottom() ? 'next' : null
      touchPull = 0
    }
    const onTouchMove = (e: TouchEvent) => {
      if (!touchEdge) return
      const dy = e.touches[0].clientY - startY
      touchPull = touchEdge === 'prev' ? dy : -dy
      if (touchPull > 0) setPull({ edge: touchEdge, amount: Math.min(1, touchPull / TOUCH_PULL) })
    }
    const onTouchEnd = () => {
      if (touchEdge && touchPull >= TOUCH_PULL) go(touchEdge)
      touchEdge = null
      setPull({ edge: null, amount: 0 })
    }

    el.addEventListener('wheel', onWheel, { passive: true })
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: true })
    el.addEventListener('touchend', onTouchEnd)
    return () => {
      clearTimeout(idle)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
    }
  }, [date, onChangeDate])

  return (
    <div className="timeline-wrap">
      <EdgeHint edge="prev" pull={pull} label={`さらに上へスクロールで ${dayLabel(at(addDays(date, -1), '00:00'))} へ`} />
      <div className="timeline-scroll" ref={ref} style={{ ['--ppm' as string]: `${PPM}px` }}>
        <DayPart date={date} hours={24} blocks={blocks} />
        <DayPart date={next} hours={3} blocks={blocks} next />
      </div>
      <EdgeHint edge="next" pull={pull} label={`さらに下へスクロールで ${dayLabel(at(next, '00:00'))} へ`} />
    </div>
  )
}

function EdgeHint({ edge, pull, label }: { edge: Edge; pull: { edge: Edge; amount: number }; label: string }) {
  const active = pull.edge === edge
  return (
    <div className={`edge-hint ${edge}${active ? ' active' : ''}`} aria-hidden={!active}>
      <span className="edge-bar" style={{ width: `${(active ? pull.amount : 0) * 100}%` }} />
      <span>{label}</span>
    </div>
  )
}

function DayPart({ date, hours, blocks, next }: { date: string; hours: number; blocks: Block[]; next?: boolean }) {
  const subjects = useSubjects()
  const start = at(date, '00:00')
  const end = new Date(start.getTime() + hours * 3600000)
  const mine = blocks.filter((b) => new Date(b.start) >= start && new Date(b.start) < end)
  const now = new Date()
  return (
    <div className={`day${next ? ' next' : ''}`}>
      <div className="day-label">
        {dayLabel(start)}
        {next && <span className="muted">　翌日・0〜3時</span>}
      </div>
      <div className="day-body" style={{ height: `calc(${hours * 60} * var(--ppm))` }}>
        <div className="ticks" />
        {Array.from({ length: hours }, (_, h) => (
          <div key={h} className="hour" style={{ top: `calc(${h * 60} * var(--ppm))` }}>
            <span>{h}:00</span>
          </div>
        ))}
        {now >= start && now < end && <div className="now-line" style={{ top: `calc(${minutesBetween(start, now)} * var(--ppm))` }} />}
        {mine.map((b) => {
          const color = b.kind === 'fixed' ? 'var(--muted)' : ((b.subjectId && subjects.get(b.subjectId)?.color) ?? NO_SUBJECT_COLOR)
          const mins = minutesBetween(new Date(b.start), new Date(b.end))
          return (
            <div
              key={b.id}
              className={`block ${b.kind}${mins < 20 ? ' short' : ''}${isDone(b, now) ? ' done' : ''}${b.status === 'skipped' ? ' skipped' : ''}`}
              style={{
                top: `calc(${minutesBetween(start, new Date(b.start))} * var(--ppm))`,
                height: `calc(${mins} * var(--ppm) - 2px)`,
                ['--c' as string]: color,
              }}
              title={`${hm(b.start)}〜${hm(b.end)} ${b.title}`}
            >
              <span className="block-title">{b.title}</span>
              {mins >= 25 && (
                <span className="block-time">
                  {hm(b.start)}〜{hm(b.end)}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
