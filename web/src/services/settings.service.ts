import { updateState } from '@/data/store'
import type { CompanySettings } from '@/data/types'
import { currentUser } from './session'

export function saveSettings(settings: CompanySettings): void {
  const { companyId } = currentUser()
  updateState((s) => ({ ...s, settings: { ...s.settings, [companyId]: settings } }))
}
