import { api, ApiError } from '@/api/client'
import { t } from '@/i18n'
import { clearSession, refresh } from '@/data/store'

export type LoginResult = { ok: true } | { ok: false; error: string }

export async function login(identifier: string, password: string): Promise<LoginResult> {
  if (!identifier.trim()) return { ok: false, error: t('Enter your username or email.') }
  if (!password) return { ok: false, error: t('Enter your password.') }
  try {
    await api('POST', '/auth/login', { identifier: identifier.trim(), password })
  } catch (err) {
    return {
      ok: false,
      error: err instanceof ApiError ? t(err.message) : t('Could not log in. Please try again.'),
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
