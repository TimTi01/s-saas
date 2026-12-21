/** Pure rules of the follow-up feature: when a message is allowed to be sent. Easy to test. */

const MINUTE = 60_000
export const DAY_MS = 24 * 60 * 60 * 1000

const OPT_OUT =
  /\b(stop (writing|messaging|texting|contacting)|do not (message|write|contact|text)|don'?t (message|write|contact|text)|unsubscribe|leave me alone|not interested|no longer interested)\b|^\s*stop\s*[.!]*\s*$|не\s+пишите|не\s+пиши\b|не\s+беспокойте|не\s+звоните|отстаньте|прекратите|хватит\s+писать|не\s+интересует|больше\s+не\s+интересно|отпишите|отписаться|не\s+надо\s+(мне\s+)?(писать|звонить|беспокоить)/i

/** The customer asks to be left alone. Then no follow-up is ever sent to this chat. */
export function looksLikeOptOut(text: string): boolean {
  return OPT_OUT.test(text)
}

export function timeOfDayMinutes(ts: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(
    new Date(ts),
  )
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  return h * 60 + m
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Is this moment inside the daily sending window, in the company's local time? */
export function inWindow(ts: number, start: string, end: string, timeZone: string): boolean {
  const t = timeOfDayMinutes(ts, timeZone)
  return t >= toMinutes(start) && t < toMinutes(end)
}

/** The first moment at or after `ts` that is inside the window. */
export function nextInWindow(ts: number, start: string, end: string, timeZone: string): number {
  let t = ts
  // Ten-minute steps are plenty: the window is a daily range, so a match exists within 24 hours.
  for (let i = 0; i < 24 * 6 + 1 && !inWindow(t, start, end, timeZone); i++) t += 10 * MINUTE
  return t
}

export type Verdict = 'wait' | 'send' | 'drop'

/**
 * Decides what to do with a silent chat right now.
 * - wait: not time yet.
 * - send: due, inside the window, and not too late.
 * - drop: it was due long ago (the server was down, for example). Better no message than a stale one.
 */
export function decide(input: {
  now: number
  lastMessageAt: number
  stepHours: number
  lastFollowUpAt: number | null
  windowStart: string
  windowEnd: string
  timeZone: string
  maxOverdueMs: number
}): Verdict {
  const { now, lastMessageAt, stepHours, lastFollowUpAt, windowStart, windowEnd, timeZone, maxOverdueMs } = input
  // After the silence, and never within a day of the previous follow-up.
  const due = Math.max(lastMessageAt + stepHours * 60 * MINUTE, (lastFollowUpAt ?? 0) + DAY_MS)
  const when = nextInWindow(due, windowStart, windowEnd, timeZone)
  if (now < when) return 'wait'
  if (now - when > maxOverdueMs) return 'drop'
  return inWindow(now, windowStart, windowEnd, timeZone) ? 'send' : 'wait'
}
