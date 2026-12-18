import { useMemo } from 'react'
import { useAppState } from '@/data/store'
import type {
  Company,
  CompanySettings,
  Conversation,
  Customer,
  Lead,
  LeadEvent,
  Message,
  User,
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
}

/**
 * Data of the signed-in user's company only. Every list is filtered by
 * companyId, so one company can never see another company's records.
 */
export function useTenant(): TenantData | null {
  const state = useAppState()
  return useMemo(() => {
    const user = state.users.find((u) => u.id === state.sessionUserId)
    if (!user) return null
    const companyId = user.companyId
    const company = state.companies.find((c) => c.id === companyId)
    const settings = state.settings[companyId]
    if (!company || !settings) return null
    const own = <T extends { companyId: string }>(list: T[]) =>
      list.filter((x) => x.companyId === companyId)
    return {
      user,
      company,
      settings,
      customers: own(state.customers),
      conversations: own(state.conversations),
      messages: own(state.messages),
      leads: own(state.leads),
      leadEvents: own(state.leadEvents),
    }
  }, [state])
}

/** Same as useTenant but for screens that are only rendered after login. */
export function useRequiredTenant(): TenantData {
  const tenant = useTenant()
  if (!tenant) throw new Error('Tenant data requested without a session')
  return tenant
}
