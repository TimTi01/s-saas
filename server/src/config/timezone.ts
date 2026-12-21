import { env } from './env.js'

/** Time zones an administrator can choose. Both have no daylight saving, so a "day" never changes length. */
export const TIMEZONES = [
  { id: 'Asia/Bangkok', label: 'UTC+7 · Bangkok' },
  { id: 'Europe/Moscow', label: 'UTC+3 · Moscow' },
] as const

export type TimezoneId = (typeof TIMEZONES)[number]['id']

export const isTimezone = (v: string): v is TimezoneId => TIMEZONES.some((t) => t.id === v)

let current: string = isTimezone(env.COMPANY_TIMEZONE) ? env.COMPANY_TIMEZONE : TIMEZONES[0].id

/** The time zone of the whole service: "today", the follow-up window and the date given to the AI. */
export function getTimezone(): string {
  return current
}

export function setTimezone(id: string): void {
  if (isTimezone(id)) current = id
}

const dayFormats = new Map<string, Intl.DateTimeFormat>()

/** `YYYY-MM-DD` of a moment in the current service time zone. */
export function dayKeyOf(ts: number | Date): string {
  let f = dayFormats.get(current)
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: current, year: 'numeric', month: '2-digit', day: '2-digit' })
    dayFormats.set(current, f)
  }
  return f.format(ts)
}
