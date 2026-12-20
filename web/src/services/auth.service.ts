import { api, ApiError } from '@/api/client'
import { clearSession, refresh } from '@/data/store'

export type LoginResult = { ok: true } | { ok: false; error: string }

export async function login(identifier: string, password: string): Promise<LoginResult> {
  if (!identifier.trim()) return { ok: false, error: 'Enter your username or email.' }
  if (!password) return { ok: false, error: 'Enter your password.' }
  try {
    await api('POST', '/auth/login', { identifier: identifier.trim(), password })
  } catch (err) {
    return {
      ok: false,
      error: err instanceof ApiError ? err.message : 'Could not log in. Please try again.',
    }
  }
  await refresh(true)
  return { ok: true }
}

export async function logout(): Promise<void> {
  try {
    await api('POST', '/auth/logout')
  } finally {
    clearSession()
  }
}
