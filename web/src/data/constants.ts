import { t } from '@/i18n'
import type { Channel, ConversationStatus, StageId } from './types'

/** Labels are read through a getter, so they follow the language chosen at the moment of use. */
function localized<T extends string>(items: { id: T; label: string }[]): { id: T; label: string }[] {
  return items.map((item) => ({
    id: item.id,
    get label() {
      return t(item.label)
    },
  }))
}

function labelMap<T extends string>(items: { id: T; label: string }[]): Record<T, string> {
  const map = {} as Record<T, string>
  for (const item of items) Object.defineProperty(map, item.id, { get: () => item.label, enumerable: true })
  return map
}

export const STAGES = localized<StageId>([
  { id: 'new_lead', label: 'New Lead' },
  { id: 'qualification', label: 'Qualification' },
  { id: 'calculation', label: 'Calculation' },
  { id: 'ready_to_measure', label: 'Ready to measure' },
  { id: 'measurement', label: 'Measurement booked' },
  { id: 'ready_to_pay', label: 'Ready to pay' },
  { id: 'sale', label: 'Sale' },
])

export const STAGE_LABEL: Record<StageId, string> = labelMap(STAGES)

export const CONVERSATION_STATUSES = localized<ConversationStatus>([
  { id: 'ai_working', label: 'AI working' },
  { id: 'needs_manager', label: 'Needs manager' },
  { id: 'manager_handling', label: 'Manager handling' },
  { id: 'waiting_customer', label: 'Waiting for customer reply' },
  { id: 'closed', label: 'Closed' },
])

export const STATUS_LABEL: Record<ConversationStatus, string> = labelMap(CONVERSATION_STATUSES)

export const CHANNELS: { id: Channel; label: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp' },
]

export const CHANNEL_LABEL: Record<Channel, string> = { whatsapp: 'WhatsApp' }
