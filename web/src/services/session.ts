import { getState } from '@/data/store'
import type { AppState, Customer, ID, User } from '@/data/types'
import { normalizePhone, phoneKey } from '@/lib/phone'

export function uid(prefix: string): ID {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

/** The signed-in user. All writes derive the tenant (company) from this. */
export function currentUser(): User {
  const s = getState()
  const user = s.users.find((u) => u.id === s.sessionUserId)
  if (!user) throw new Error('Not authenticated')
  return user
}

/**
 * Finds a customer in the company by phone number (ignoring formatting),
 * or adds a new one. Keeps customers de-duplicated.
 */
export function upsertCustomer(
  s: AppState,
  companyId: ID,
  phone: string,
  name: string | null,
  now: number,
): { state: AppState; customer: Customer; reused: boolean } {
  const key = phoneKey(phone)
  const existing = s.customers.find(
    (c) => c.companyId === companyId && phoneKey(c.phone) === key,
  )
  if (existing) {
    if (!existing.name && name) {
      const updated = { ...existing, name }
      return {
        state: {
          ...s,
          customers: s.customers.map((c) => (c.id === existing.id ? updated : c)),
        },
        customer: updated,
        reused: true,
      }
    }
    return { state: s, customer: existing, reused: true }
  }
  const customer: Customer = {
    id: uid('cu'),
    companyId,
    name,
    phone: normalizePhone(phone),
    createdAt: now,
  }
  return { state: { ...s, customers: [...s.customers, customer] }, customer, reused: false }
}
