export type ID = string

export interface Company {
  id: ID
  name: string
}

export interface User {
  id: ID
  companyId: ID
  name: string
  email: string
  username: string
  /** Mock only. A real backend must store a password hash, never plain text. */
  password: string
}

export type Channel = 'whatsapp'

export interface Customer {
  id: ID
  companyId: ID
  name: string | null
  phone: string
  createdAt: number
}

export type ConversationStatus =
  | 'ai_working'
  | 'needs_manager'
  | 'manager_handling'
  | 'waiting_customer'
  | 'closed'

export type ControlMode = 'ai' | 'manager'

export interface Conversation {
  id: ID
  companyId: ID
  customerId: ID
  channel: Channel
  status: ConversationStatus
  controlMode: ControlMode
  /** Internal note for the AI. Never shown to the customer as a message. */
  initialContext: string | null
  unread: boolean
  createdAt: number
  lastMessageAt: number
}

export type MessageSender = 'customer' | 'ai' | 'manager' | 'system'

export interface Message {
  id: ID
  companyId: ID
  conversationId: ID
  sender: MessageSender
  body: string
  createdAt: number
}

export type StageId =
  | 'new_lead'
  | 'qualification'
  | 'calculation'
  | 'measurement'
  | 'sale'

export interface Lead {
  id: ID
  companyId: ID
  customerId: ID
  conversationId: ID | null
  stage: StageId
  /** Short description of the product or service requested. */
  description: string
  value: number | null
  lost: boolean
  createdAt: number
}

export interface Actor {
  type: 'user' | 'ai' | 'system'
  name: string
}

export type LeadEventKind = 'created' | 'stage_changed' | 'marked_lost' | 'reopened'

export interface LeadEvent {
  id: ID
  companyId: ID
  leadId: ID
  kind: LeadEventKind
  fromStage: StageId | null
  toStage: StageId | null
  at: number
  by: Actor
}

export interface FaqItem {
  id: ID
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

export interface AppState {
  version: number
  sessionUserId: ID | null
  companies: Company[]
  users: User[]
  customers: Customer[]
  conversations: Conversation[]
  messages: Message[]
  leads: Lead[]
  leadEvents: LeadEvent[]
  settings: Record<ID, CompanySettings>
}
