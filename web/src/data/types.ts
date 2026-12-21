// Types of the data the backend returns (see server/src/common/types.ts).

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
  role: 'admin' | 'member'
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

export interface MessageMedia {
  kind: 'image' | 'audio' | 'video' | 'file'
  mimetype: string
  filename: string | null
  size: number
}

export interface Message {
  id: ID
  companyId: ID
  conversationId: ID
  sender: MessageSender
  body: string
  createdAt: number
  media?: MessageMedia | null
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

export type NotificationKind = 'new_message' | 'handover' | 'error' | 'whatsapp'

export interface AppNotification {
  id: ID
  kind: NotificationKind
  title: string
  body: string
  conversationId: ID | null
  createdAt: number
  read: boolean
}
