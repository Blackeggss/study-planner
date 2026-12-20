/** ローカル日付 'YYYY-MM-DD' */
export function dateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 'YYYY-MM-DD' と 'HH:mm' からローカル時刻の Date */
export function at(date: string, hhmm: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = hhmm.split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm)
}

export function addDays(date: string, n: number): string {
  const d = at(date, '00:00')
  d.setDate(d.getDate() + n)
  return dateKey(d)
}

export const minutesBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 60000)
export const addMinutes = (d: Date, m: number) => new Date(d.getTime() + m * 60000)

/**
 * 時刻文字列を UTC の ISO 形式（…Z）にそろえる。
 * DB の検索や並べ替えは文字列比較なので、'+09:00' 付きと 'Z' 付きが混ざると順番が狂う。
 */
export const normIso = (s: string) => new Date(s).toISOString()

export function normalizeTimes<T extends { start: string; end: string | null }>(x: T): T {
  return { ...x, start: normIso(x.start), end: x.end === null ? null : normIso(x.end) }
}
