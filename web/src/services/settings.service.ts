import { api } from '@/api/client'
import { refresh } from '@/data/store'
import type { CompanySettings } from '@/data/types'

export async function saveSettings(settings: CompanySettings): Promise<void> {
  await api('PUT', '/settings', settings)
  await refresh(true)
}
