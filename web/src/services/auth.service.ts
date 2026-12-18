import { getState, updateState } from '@/data/store'

export type LoginResult = { ok: true } | { ok: false; error: string }

/** Mock authentication. Replace with a real API call when a backend exists. */
export function login(identifier: string, password: string): LoginResult {
  const id = identifier.trim().toLowerCase()
  if (!id) return { ok: false, error: 'Enter your username or email.' }
  if (!password) return { ok: false, error: 'Enter your password.' }

  const user = getState().users.find(
    (u) => u.email.toLowerCase() === id || u.username.toLowerCase() === id,
  )
  if (!user || user.password !== password) {
    return { ok: false, error: 'Incorrect username or password.' }
  }
  updateState((s) => ({ ...s, sessionUserId: user.id }))
  return { ok: true }
}

export function logout(): void {
  updateState((s) => ({ ...s, sessionUserId: null }))
}
