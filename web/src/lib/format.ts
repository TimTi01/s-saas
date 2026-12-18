import { COMPANY_TIMEZONE } from '@/config'

const tz = COMPANY_TIMEZONE

const dayKeyFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: tz,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: tz,
  hour: '2-digit',
  minute: '2-digit',
})
const dayMonthFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: tz,
  day: 'numeric',
  month: 'short',
})
const fullDateFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: tz,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const yearFmt = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric' })

/** `YYYY-MM-DD` of a timestamp in the company timezone. */
export function dayKey(ts: number): string {
  return dayKeyFmt.format(ts)
}

export function addDaysToKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}

export function formatTime(ts: number): string {
  return timeFmt.format(ts)
}

export function formatDate(ts: number): string {
  return fullDateFmt.format(ts)
}

export function formatDateTime(ts: number): string {
  return `${dayMonthFmt.format(ts)}, ${timeFmt.format(ts)}`
}

/** Compact date for lists: time for today, day+month this year, full date otherwise. */
export function formatListDate(ts: number, now = Date.now()): string {
  if (dayKey(ts) === dayKey(now)) return formatTime(ts)
  if (yearFmt.format(ts) === yearFmt.format(now)) return dayMonthFmt.format(ts)
  return fullDateFmt.format(ts)
}

export function formatDayLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return dayMonthFmt.format(new Date(Date.UTC(y, m - 1, d, 12)))
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value)
}

export function initials(name: string | null, fallback = '#'): string {
  if (!name) return fallback
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || fallback
}
