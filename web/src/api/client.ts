/** Error returned by the backend, with a message that is safe to show to the user. */
import { t } from '@/i18n'
export class ApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(message: string, status: number, body: unknown) {
    super(message)
    this.status = status
    this.body = body
  }
}

function messageOf(body: unknown, status: number): string {
  if (status === 429) return t('Too many attempts. Please wait a minute and try again.')
  if (body && typeof body === 'object' && 'message' in body) {
    const m = (body as { message: unknown }).message
    if (typeof m === 'string') return m
    if (Array.isArray(m) && typeof m[0] === 'string') return m[0]
  }
  if (status >= 500) return t('The server had a problem. Please try again.')
  return t('Request failed ({n}).', { n: status })
}

/** All backend calls go through here, so errors and sessions are handled in one place. */
export async function api<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(t('Cannot reach the server. Check your connection.'), 0, null)
  }
  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }
  if (!res.ok) throw new ApiError(messageOf(data, res.status), res.status, data)
  return data as T
}
