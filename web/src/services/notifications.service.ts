import { api } from '@/api/client'
import { refresh } from '@/data/store'
import type { ID } from '@/data/types'

export async function markNotificationRead(id: ID): Promise<void> {
  await api('POST', `/notifications/${id}/read`)
  await refresh(true)
}

export async function markAllNotificationsRead(): Promise<void> {
  await api('POST', '/notifications/read-all')
  await refresh(true)
}
