import { useEffect, useState } from 'react'
import { api } from '@/api/client'

export interface SystemStatus {
  ai: { enabled: boolean; model: string }
  whatsapp: { configured: boolean; status: string | null; error?: string }
  webhookSecretConfigured: boolean
}

/** Health of the integrations, refreshed every 30 seconds. Null until the first answer. */
export function useSystemStatus(): SystemStatus | null {
  const [status, setStatus] = useState<SystemStatus | null>(null)
  useEffect(() => {
    let cancelled = false
    const load = () =>
      api<SystemStatus>('GET', '/system/status')
        .then((s) => !cancelled && setStatus(s))
        .catch(() => undefined)
    void load()
    const timer = setInterval(load, 30_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])
  return status
}
