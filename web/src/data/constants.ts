import type { Channel, ConversationStatus, StageId } from './types'

export const STAGES: { id: StageId; label: string }[] = [
  { id: 'new_lead', label: 'New Lead' },
  { id: 'qualification', label: 'Qualification' },
  { id: 'calculation', label: 'Calculation' },
  { id: 'measurement', label: 'Measurement' },
  { id: 'sale', label: 'Sale' },
]

export const STAGE_LABEL: Record<StageId, string> = Object.fromEntries(
  STAGES.map((s) => [s.id, s.label]),
) as Record<StageId, string>

export const CONVERSATION_STATUSES: { id: ConversationStatus; label: string }[] = [
  { id: 'ai_working', label: 'AI working' },
  { id: 'needs_manager', label: 'Needs manager' },
  { id: 'manager_handling', label: 'Manager handling' },
  { id: 'waiting_customer', label: 'Waiting for customer' },
  { id: 'closed', label: 'Closed' },
]

export const STATUS_LABEL: Record<ConversationStatus, string> = Object.fromEntries(
  CONVERSATION_STATUSES.map((s) => [s.id, s.label]),
) as Record<ConversationStatus, string>

export const CHANNELS: { id: Channel; label: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp' },
]

export const CHANNEL_LABEL: Record<Channel, string> = { whatsapp: 'WhatsApp' }
