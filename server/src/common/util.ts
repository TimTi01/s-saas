import { randomBytes } from 'node:crypto'

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${randomBytes(5).toString('hex')}`
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Digits only. Two numbers with the same digits are the same customer. */
export function phoneKey(phone: string): string {
  return phone.replace(/\D/g, '')
}

export function normalizePhone(phone: string): string {
  return `+${phoneKey(phone)}`
}

export function validatePhone(phone: string): string | null {
  const trimmed = phone.trim()
  if (!trimmed) return 'Phone number is required.'
  if (!/^\+?[\d\s\-().]+$/.test(trimmed)) {
    return 'Use digits only, with an optional leading + (e.g. +61 412 345 678).'
  }
  const digits = phoneKey(trimmed).length
  if (digits < 7 || digits > 15) return 'Phone number must have 7 to 15 digits.'
  return null
}

/**
 * Runs tasks with the same key one after another. Used so that two webhook
 * events for the same chat can never create two conversations or two replies.
 */
export class KeyedMutex {
  private tails = new Map<string, Promise<unknown>>()

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const prev = this.tails.get(key) ?? Promise.resolve()
    const next = prev.then(task, task)
    const tail = next.catch(() => undefined)
    this.tails.set(key, tail)
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key)
    })
    return next
  }
}
