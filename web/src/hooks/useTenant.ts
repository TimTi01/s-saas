import { useMemo } from 'react'
import { useStore } from '@/data/store'
import type {
  Company,
  CompanySettings,
  Conversation,
  Customer,
  Lead,
  LeadEvent,
  Message,
  User,
  AppNotification,
} from '@/data/types'

export interface TenantData {
  user: User
  company: Company
  settings: CompanySettings
  customers: Customer[]
  conversations: Conversation[]
  messages: Message[]
  leads: Lead[]
  leadEvents: LeadEvent[]
  notifications: AppNotification[]
}

/**
 * Data of the signed-in user's company. The backend only ever sends the
 * user's own company, so nothing from another company can appear here.
 */
export function useTenant(): TenantData | null {
  const { snapshot } = useStore()
  return useMemo(() => {
    if (!snapshot) return null
    const { revision: _revision, ...data } = snapshot
    return data
  }, [snapshot])
}

/** Same as useTenant but for screens that are only rendered after login. */
export function useRequiredTenant(): TenantData {
  const tenant = useTenant()
  if (!tenant) throw new Error('Tenant data requested without a session')
  return tenant
}
