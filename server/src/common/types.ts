// Domain types. They mirror web/src/data/types.ts and add server-only fields.

export type Id = string

export type Channel = 'whatsapp'

export type ConversationStatus =
  | 'ai_working'
  | 'needs_manager'
  | 'manager_handling'
  | 'waiting_customer'
  | 'closed'

export type ControlMode = 'ai' | 'manager'
export type MessageSender = 'customer' | 'ai' | 'manager' | 'system'

export type StageId = 'new_lead' | 'qualification' | 'calculation' | 'measurement' | 'sale'
export const STAGE_ORDER: StageId[] = [
  'new_lead',
  'qualification',
  'calculation',
  'measurement',
  'sale',
]
export const CONVERSATION_STATUSES: ConversationStatus[] = [
  'ai_working',
  'needs_manager',
  'manager_handling',
  'waiting_customer',
  'closed',
]

export interface Company {
  id: Id
  name: string
  /** Name of this company's WhatsApp session in WAHA. Set when the company connects a number. */
  whatsappSession?: string
}

export type UserRole = 'admin' | 'member'

export interface UserRow {
  id: Id
  companyId: Id
  name: string
  email: string
  username: string
  passwordHash: string
  /** Absent means a normal company user. */
  role?: UserRole
}

export interface CustomerRow {
  id: Id
  companyId: Id
  name: string | null
  /** Display phone, e.g. +61412345678. */
  phone: string
  /** Digits only. Used to find duplicates. */
  phoneKey: string
  createdAt: number
}

export interface ConversationRow {
  id: Id
  companyId: Id
  customerId: Id
  channel: Channel
  status: ConversationStatus
  controlMode: ControlMode
  /** Internal note for the AI. Never sent to the customer. */
  initialContext: string | null
  unread: boolean
  createdAt: number
  lastMessageAt: number
  /** WhatsApp chat id used to reply, e.g. 123@lid. */
  externalChatId: string | null
}

export type MediaKind = 'image' | 'audio' | 'video' | 'file'

/** A file attached to a message. The bytes live in DATA_DIR/media/<company>/<message id>. */
export interface MediaRef {
  kind: MediaKind
  mimetype: string
  filename: string | null
  size: number
}

export interface MessageRow {
  id: Id
  companyId: Id
  conversationId: Id
  sender: MessageSender
  body: string
  createdAt: number
  /** WhatsApp message id, used to ignore duplicate webhook deliveries. */
  externalId: string | null
  media?: MediaRef | null
}

export interface LeadRow {
  id: Id
  companyId: Id
  customerId: Id
  conversationId: Id | null
  stage: StageId
  description: string
  value: number | null
  lost: boolean
  createdAt: number
}

export interface Actor {
  type: 'user' | 'ai' | 'system'
  name: string
}

export interface LeadEventRow {
  id: Id
  companyId: Id
  leadId: Id
  kind: 'created' | 'stage_changed' | 'marked_lost' | 'reopened'
  fromStage: StageId | null
  toStage: StageId | null
  at: number
  by: Actor
}

export interface FaqItem {
  id: Id
  question: string
  answer: string
}

export interface CompanySettings {
  companyName: string
  businessDescription: string
  workingHours: string
  contactDetails: string
  productsAndServices: string
  pricingTerms: string
  paymentTerms: string
  deliveryAndInstallation: string
  warrantyConditions: string
  faq: FaqItem[]
  restrictions: string
}

/** Settings are stored one row per company; the row id equals the company id. */
export interface SettingsRow extends CompanySettings {
  id: Id
  companyId: Id
}

export function emptySettings(companyName: string): CompanySettings {
  return {
    companyName,
    businessDescription: '',
    workingHours: '',
    contactDetails: '',
    productsAndServices: '',
    pricingTerms: '',
    paymentTerms: '',
    deliveryAndInstallation: '',
    warrantyConditions: '',
    faq: [],
    restrictions: '',
  }
}

export interface SessionUser {
  id: Id
  companyId: Id
  name: string
  email: string
  username: string
  role: UserRole
}

/**
 * What the AI cost, summed per company, day and model. Not one row per request,
 * so the data file stays small. The id is "<company>|<day>|<model>".
 */
export interface UsageRow {
  id: Id
  companyId: Id
  /** YYYY-MM-DD in the company timezone. */
  day: string
  model: string
  requests: number
  /** Prompt tokens that DeepSeek served from its cache (cheaper). */
  promptCacheHit: number
  promptCacheMiss: number
  completion: number
}

export type NotificationKind = 'new_message' | 'handover' | 'error' | 'whatsapp'

/** Shown in the bell of every user of the company. */
export interface NotificationRow {
  id: Id
  companyId: Id
  kind: NotificationKind
  title: string
  body: string
  conversationId: Id | null
  createdAt: number
  read: boolean
}
