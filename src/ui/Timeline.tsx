import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BlockEditor } from './BlockEditor'
import { dragTimes, newBlockDraft, restoreBlock, saveBlockTimes, toggleDone, type DragMode } from './blockEdit'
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
 */
export function Timeline({ date, onChangeDate }: { date: string; onChangeDate: (d: string) => void }) {
  const next = addDays(date, 1)
  const from = at(date, '00:00').toISOString()
  const to = at(next, '03:00').toISOString()
  const blocks = useLiveQuery(() => db.blocks.where('start').between(from, to).filter((b) => !b.deleted).toArray(), [from, to]) ?? []
  const ref = useRef<HTMLDivElement>(null)
  const pendingScroll = useRef<'top' | 'bottom' | 'now'>('now')
  /** 日付を切り替えた直後は、慣性スクロールの残りで遠くへ流れないよう少しの間スクロールを止める */
  const settleUntil = useRef(0)
  const switchedAt = useRef(0)
  const [pull, setPull] = useState<{ edge: Edge; amount: number }>({ edge: null, amount: 0 })
  const [editing, setEditing] = useState<{ block: Block; isNew: boolean } | null>(null)
  const [deleted, setDeleted] = useState<Block | null>(null)
  useEffect(() => {
    if (!deleted) return
    const t = setTimeout(() => setDeleted(null), 6000)
    return () => clearTimeout(t)
  }, [deleted])
  const onOpen = (block: Block, isNew: boolean) => setEditing({ block, isNew })

  // 日付が変わったときのスクロール位置（前日へ→その日の一番遅い時間、翌日へ→一番上、それ以外→今の時刻）
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const how = pendingScroll.current
    const apply = () => {
      if (how === 'top') el.scrollTop = 0
      else if (how === 'bottom') {
        // 前の日の一番遅い時間（24時の境目）が画面の下端に来るように
        const nextPart = el.querySelector<HTMLElement>('.day.next')
        el.scrollTop = nextPart ? nextPart.offsetTop - el.clientHeight : el.scrollHeight
      } else {
        const now = new Date()
        const base = date === dateKey(now) ? minutesBetween(at(date, '00:00'), now) - 60 : 7 * 60
        el.scrollTop = Math.max(0, base * PPM)
      }
    }
    apply()
    // 「さらにスクロールで…」の表示が消えると画面の高さが変わるので、消えた後にもう一度合わせる
    const t = window.setTimeout(apply, 80)
    pendingScroll.current = 'now'
    setPull({ edge: null, amount: 0 })
    return () => clearTimeout(t)
  }, [date])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const atTop = () => el.scrollTop <= 0
    const atBottom = () => el.scrollTop + el.clientHeight >= el.scrollHeight - 1
    const go = (edge: Edge) => {
      pendingScroll.current = edge === 'prev' ? 'bottom' : 'top'
      switchedAt.current = Date.now()
      settleUntil.current = Date.now() + 700
      // iPhone の慣性スクロールを止める
      el.style.overflowY = 'hidden'
      setTimeout(() => (el.style.overflowY = ''), 450)
      onChangeDate(addDays(date, edge === 'prev' ? -1 : 1))
    }

    let wheelPull = 0
    let wheelEdge: Edge = null
    let idle: number | undefined
    const onWheel = (e: WheelEvent) => {
      if (Date.now() < settleUntil.current) {
        // 切り替え直後のホイール（トラックパッドの慣性）は捨てる。続いている間は延長（最大1.5秒）
        e.preventDefault()
        settleUntil.current = Math.max(settleUntil.current, Math.min(Date.now() + 200, switchedAt.current + 1500))
        return
      }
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

    el.addEventListener('wheel', onWheel, { passive: false })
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
        <DayPart date={date} hours={24} blocks={blocks} scrollRef={ref} onOpen={onOpen} />
        <DayPart date={next} hours={3} blocks={blocks} next scrollRef={ref} onOpen={onOpen} />
      </div>
      <EdgeHint edge="next" pull={pull} label={`さらに下へスクロールで ${dayLabel(at(next, '00:00'))} へ`} />
      {editing && <BlockEditor block={editing.block} isNew={editing.isNew} onClose={() => setEditing(null)} onDeleted={setDeleted} />}
      {deleted && (
        <div className="toast" role="status">
          「{deleted.title}」を削除しました
          <button
            onClick={() => {
              void restoreBlock(deleted)
              setDeleted(null)
            }}
          >
            元に戻す
          </button>
        </div>
      )}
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

interface PartProps {
  date: string
  hours: number
  blocks: Block[]
  next?: boolean
  scrollRef: React.RefObject<HTMLDivElement | null>
  onOpen: (b: Block, isNew: boolean) => void
}

const LONG_PRESS_MS = 350
const DOUBLE_TAP_MS = 500
const MOVE_TOLERANCE = 8

/**
 * 1日分（または翌日の先頭3時間）の表示と、予定の直接操作。
 * - 予定をドラッグで移動、上下の端で伸縮（10分単位）。iPhone は予定を長押ししてから動かす
 * - 予定を1回タップ/クリック → 選択、2回続けて → 編集シート。左上の □ で完了チェック
 * - 空いた所をダブルクリック（iPhone は長押し）→ その時刻に予定を追加
 */
function DayPart({ date, hours, blocks, next, scrollRef, onOpen }: PartProps) {
  const subjects = useSubjects()
  const start = at(date, '00:00')
  const end = new Date(start.getTime() + hours * 3600000)
  const mine = blocks.filter((b) => new Date(b.start) >= start && new Date(b.start) < end)
  const now = new Date()
  const bodyRef = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<{ id: string; start: string; end: string } | null>(null)
  /** 1回目のタップは選択だけ。続けてもう1回タップ（ダブルクリック）で編集を開く */
  const [selected, setSelected] = useState<string | null>(null)
  const lastTap = useRef<{ id: string; at: number } | null>(null)
  const tap = (b: Block) => {
    const t = Date.now()
    if (lastTap.current?.id === b.id && t - lastTap.current.at < DOUBLE_TAP_MS) {
      lastTap.current = null
      setSelected(null)
      onOpen(b, false)
    } else {
      lastTap.current = { id: b.id, at: t }
      setSelected(b.id)
    }
  }

  /** 指の位置 → その日の 0:00 からの分 */
  const minuteAt = (clientY: number) => {
    const r = bodyRef.current!.getBoundingClientRect()
    return Math.max(0, Math.min(hours * 60, (clientY - r.top) / PPM))
  }

  /**
   * タッチでドラッグ中は、ページのスクロールを止めて touch イベントで指を追う
   * （ブラウザがスクロールを始めると pointer イベントが止まることがあるため）
   */
  const followTouch = (onY: (y: number) => void, onEnd: () => void) => {
    const el = scrollRef.current
    const move = (e: TouchEvent) => {
      e.preventDefault()
      onY(e.touches[0].clientY)
    }
    const end = () => onEnd()
    el?.addEventListener('touchmove', move, { passive: false })
    el?.addEventListener('touchend', end)
    el?.addEventListener('touchcancel', end)
    return () => {
      el?.removeEventListener('touchmove', move)
      el?.removeEventListener('touchend', end)
      el?.removeEventListener('touchcancel', end)
    }
  }

  const startDrag = (e: React.PointerEvent, b: Block, mode: DragMode) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const target = e.currentTarget as HTMLElement
    const pointerId = e.pointerId
    const startY = e.clientY
    const touch = e.pointerType !== 'mouse'
    // 端のつまみはすぐ動かせる。本体は、マウスは少し動かしたら、タッチは長押ししたらドラッグ開始
    let active = mode !== 'move'
    let moved = false
    let unlock: (() => void) | null = null
    let pressTimer: number | undefined
    let latest = { start: b.start, end: b.end }

    const moveTo = (y: number) => {
      const dy = y - startY
      moved = moved || Math.abs(dy) > 2
      latest = dragTimes(b, mode, dy / PPM)
      setPreview({ id: b.id, ...latest })
    }
    const finish = () => {
      const wasActive = active
      cleanup()
      if (wasActive && moved && (latest.start !== b.start || latest.end !== b.end)) void saveBlockTimes(b.id, latest)
      else if (!moved && mode === 'move') tap(b)
      setPreview(null)
    }
    const activate = () => {
      active = true
      if (touch) unlock = followTouch(moveTo, finish)
      else {
        try {
          target.setPointerCapture(pointerId)
        } catch {
          /* 指が離れていたら何もしない */
        }
      }
      navigator.vibrate?.(10)
      setPreview({ id: b.id, ...latest })
    }
    if (active) activate()
    else if (touch) pressTimer = window.setTimeout(activate, LONG_PRESS_MS)

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      const dy = ev.clientY - startY
      if (!active) {
        if (Math.abs(dy) > MOVE_TOLERANCE) {
          if (touch) return cleanup() // 長押し前に動いた = スクロール
          activate()
        } else return
      }
      if (!touch) moveTo(ev.clientY)
    }
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      // タッチでドラッグ中は touchend で終える（pointercancel が先に来ることがある）
      if (touch && active) return
      if (ev.type === 'pointercancel') return cleanup()
      finish()
    }
    const cleanup = () => {
      clearTimeout(pressTimer)
      unlock?.()
      unlock = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (!active) setPreview(null)
      active = false
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  /** 空いた所: PC はダブルクリック、タッチは長押しで追加 */
  const addAt = (clientY: number) => onOpen(newBlockDraft(new Date(start.getTime() + minuteAt(clientY) * 60000 - 30 * 60000)), true)
  const onBodyPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' || e.target !== e.currentTarget) return
    const y = e.clientY
    const t = window.setTimeout(() => addAt(y), 500)
    const cancel = (ev: PointerEvent) => {
      if (ev.type === 'pointermove' && Math.abs(ev.clientY - y) < MOVE_TOLERANCE) return
      clearTimeout(t)
      window.removeEventListener('pointermove', cancel)
      window.removeEventListener('pointerup', cancel)
      window.removeEventListener('pointercancel', cancel)
    }
    window.addEventListener('pointermove', cancel)
    window.addEventListener('pointerup', cancel)
    window.addEventListener('pointercancel', cancel)
  }

  return (
    <div className={`day${next ? ' next' : ''}`}>
      <div className="day-label">
        {dayLabel(start)}
        {next && <span className="muted">　翌日・0〜3時</span>}
        {!next && (
          <button
            className="ghost add-btn"
            title="予定を追加"
            onClick={() => {
              const base = date === dateKey(now) ? now : at(date, '09:00')
              onOpen(newBlockDraft(new Date(Math.ceil(base.getTime() / 1800000) * 1800000)), true)
            }}
          >
            ＋ 予定を追加
          </button>
        )}
      </div>
      <div
        className="day-body"
        ref={bodyRef}
        style={{ height: `calc(${hours * 60} * var(--ppm))` }}
        onDoubleClick={(e) => e.target === e.currentTarget && addAt(e.clientY)}
        onClick={(e) => e.target === e.currentTarget && setSelected(null)}
        onPointerDown={onBodyPointerDown}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="ticks" />
        {Array.from({ length: hours }, (_, h) => (
          <div key={h} className="hour" style={{ top: `calc(${h * 60} * var(--ppm))` }}>
            <span>{h}:00</span>
          </div>
        ))}
        {now >= start && now < end && <div className="now-line" style={{ top: `calc(${minutesBetween(start, now)} * var(--ppm))` }} />}
        {mine.map((orig) => {
          const b = preview?.id === orig.id ? { ...orig, start: preview.start, end: preview.end } : orig
          const color = b.kind === 'fixed' ? 'var(--muted)' : ((b.subjectId && subjects.get(b.subjectId)?.color) ?? NO_SUBJECT_COLOR)
          const mins = minutesBetween(new Date(b.start), new Date(b.end))
          const done = isDone(orig, now)
          return (
            <div
              key={b.id}
              className={`block ${b.kind}${mins < 20 ? ' short' : ''}${done ? ' done' : ''}${b.status === 'skipped' ? ' skipped' : ''}${preview?.id === b.id ? ' dragging' : ''}${selected === b.id ? ' selected' : ''}`}
              style={{
                top: `calc(${minutesBetween(start, new Date(b.start))} * var(--ppm))`,
                height: `calc(${mins} * var(--ppm) - 2px)`,
                ['--c' as string]: color,
              }}
              title={`${hm(b.start)}〜${hm(b.end)} ${b.title}`}
              onPointerDown={(e) => startDrag(e, orig, 'move')}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span className="handle top" onPointerDown={(e) => startDrag(e, orig, 'top')} aria-hidden />
              <span className="block-line">
                {b.kind !== 'fixed' && (
                  <input
                    type="checkbox"
                    className="block-check"
                    checked={done}
                    title={done ? 'やっていないに戻す' : 'やった'}
                    aria-label="やった"
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={() => toggleDone(orig, done)}
                  />
                )}
                <span className="block-title">{b.title}</span>
              </span>
              {(mins >= 25 || preview?.id === b.id) && (
                <span className="block-time">
                  {hm(b.start)}〜{hm(b.end)}
                </span>
              )}
              <span className="handle bottom" onPointerDown={(e) => startDrag(e, orig, 'bottom')} aria-hidden />
            </div>
          )
        })}
      </div>
    </div>
  )
}
