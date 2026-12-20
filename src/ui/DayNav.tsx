import { addDays, at, dateKey } from '../model/time'
import { dayLabel } from './hooks'

/** 日付の切り替え: ‹ 今日 明日 明後日 › */
export function DayNav({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const today = dateKey(new Date())
  const quick = [
    [today, '今日'],
    [addDays(today, 1), '明日'],
    [addDays(today, 2), '明後日'],
  ] as const
  return (
    <div className="daynav">
      <button className="ghost" onClick={() => onChange(addDays(date, -1))} title="前の日" aria-label="前の日">
        ‹
      </button>
      <strong className="daynav-date">{dayLabel(at(date, '00:00'))}</strong>
      <button className="ghost" onClick={() => onChange(addDays(date, 1))} title="次の日" aria-label="次の日">
        ›
      </button>
      <span className="daynav-quick">
        {quick.map(([d, l]) => (
          <button key={l} aria-pressed={d === date} onClick={() => onChange(d)}>
            {l}
          </button>
        ))}
      </span>
    </div>
  )
}
