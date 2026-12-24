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

/** Stages of a deal. "Declined" is not a stage: it is the `lost` flag of a lead. */
export type StageId =
  | 'new_lead'
  | 'qualification'
  | 'calculation'
  | 'ready_to_measure'
  | 'measurement'
  | 'ready_to_pay'
  | 'sale'
export const STAGE_ORDER: StageId[] = [
  'new_lead',
  'qualification',
  'calculation',
  'ready_to_measure',
  'measurement',
  'ready_to_pay',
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
  /** An internal placeholder for administrator accounts. Never listed as a client, never has data. */
  service?: boolean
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
  /** Follow-ups sent since the customer last wrote. */
  followUpCount?: number
  /** When the last follow-up was sent (at most one per day, also across silences). */
  followUpAt?: number | null
  /** No more follow-ups until the customer writes again. */
  followUpDone?: boolean
  /** The customer asked to be left alone: never send follow-ups here again. */
  followUpOptOut?: boolean
  /** AI replies before this moment do not count towards the hourly limit (a manager stepped in). */
  aiQuotaResetAt?: number | null
  /** The hourly AI limit was reached: the AI stays quiet in this chat until this moment. */
  aiPausedUntil?: number | null
  /** Short overview for managers, made when they open the chat. */
  summary?: ConversationSummary
}

/** The overview a manager reads instead of the whole history. Written by the AI. */
export interface ConversationSummary {
  need: string
  discussed: string
  stage: string
  objections: string
  agreed: string
  nextStep: string
  /** Language the texts are written in ('en' | 'ru'). */
  lang: string
  /** The last chat message the overview covers; a different last message means it is outdated. */
  upToMessageId: Id
  at: number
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
  /** An AI message sent on its own because the customer went silent. */
  followUp?: boolean
}

export interface LeadRow {
  id: Id
  companyId: Id
  customerId: Id
  conversationId: Id | null
  stage: StageId
  /** Optional free note. The overview of the chat replaces it in the UI. */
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

/**
 * What the AI knows about the company. Written by the service administrator, in free form:
 * services, prices, terms, tone, rules. Customers never edit it.
 */
export interface CompanySettings {
  companyName: string
  knowledge: string
  /** How the AI speaks for this company (tone, formality, depth). Empty: the built-in default. */
  communicationStyle?: string
  /** What the AI does, where it leads the chat and when a colleague is needed. Empty: the built-in default. */
  behavior?: string
}

/** Settings are stored one row per company; the row id equals the company id. */
export interface SettingsRow extends CompanySettings {
  id: Id
  companyId: Id
}

export function emptySettings(companyName: string): CompanySettings {
  return { companyName, knowledge: '' }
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

/** Settings of the whole service, edited by administrators. One row with id "global". */
export interface ConfigRow {
  id: 'global'
  followUp: FollowUpConfig
  costs?: CostSettings
  /** The last exchange rates we managed to download. */
  fx?: FxCache
  /** One of the time zones in config/timezone.ts. Missing: the COMPANY_TIMEZONE default. */
  timezone?: string
}

export const CURRENCIES = ['USD', 'EUR', 'THB', 'RUB', 'AUD', 'GBP', 'CNY'] as const
export type CurrencyCode = (typeof CURRENCIES)[number]

/** US dollars per one million tokens, as typed in by an administrator. */
export interface ModelPrice {
  cacheHit: number
  cacheMiss: number
  output: number
}

/** Used until a price is entered by hand. The real prices are on the provider's pricing page. */
export const DEFAULT_PRICE: ModelPrice = { cacheHit: 0.028, cacheMiss: 0.28, output: 0.42 }

export interface CostSettings {
  displayCurrency: CurrencyCode
  /** Units of the currency per one US dollar. Wins over the downloaded rate. */
  manualRates: Partial<Record<CurrencyCode, number>>
  prices: Record<string, ModelPrice>
}

export interface FxCache {
  fetchedAt: number
  /** Units of the currency per one US dollar. */
  rates: Record<string, number>
}

export interface FollowUpConfig {
  enabled: boolean
  /** Hours of silence before each follow-up, counted from the previous message. At most one per day. */
  stepsHours: number[]
  /** Local company time, "HH:MM". Follow-ups are only sent inside this window. */
  windowStart: string
  windowEnd: string
}

export const DEFAULT_FOLLOW_UP: FollowUpConfig = {
  enabled: false,
  stepsHours: [4, 24, 24],
  windowStart: '10:00',
  windowEnd: '20:00',
}

/** A registration link. Only the hash of the secret is stored. */
export interface InviteRow {
  id: Id
  tokenHash: string
  label: string
  createdAt: number
  expiresAt: number
  createdBy: string
  usedAt: number | null
  usedByCompanyId: Id | null
}

/** Who looked at which company's data. */
export interface AuditRow {
  id: Id
  at: number
  adminId: Id
  adminName: string
  action: 'view_chats' | 'view_conversation' | 'view_analytics' | 'edit_company_info' | 'create_invite' | 'revoke_invite' | 'edit_config'
  companyId: Id | null
  companyName: string | null
  targetId: Id | null
}
