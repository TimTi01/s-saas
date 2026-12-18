import { getState, updateState } from '@/data/store'
import type {
  AppState,
  Channel,
  ControlMode,
  Conversation,
  ConversationStatus,
  ID,
  MessageSender,
} from '@/data/types'
import { validatePhone } from '@/lib/phone'
import { demoAiReply } from './ai-demo'
import { currentUser, uid, upsertCustomer } from './session'

export type CreateConversationResult =
  | { ok: true; conversationId: ID; customerReused: boolean }
  | { ok: false; error: string; existingConversationId?: ID }

export interface CreateConversationInput {
  phone: string
  channel: Channel
  name?: string
  context?: string
}

export function createConversation(input: CreateConversationInput): CreateConversationResult {
  const phoneError = validatePhone(input.phone)
  if (phoneError) return { ok: false, error: phoneError }

  const user = currentUser()
  const now = Date.now()
  let result: CreateConversationResult = { ok: false, error: 'Unknown error.' }

  updateState((s) => {
    const { state, customer, reused } = upsertCustomer(
      s,
      user.companyId,
      input.phone,
      input.name?.trim() || null,
      now,
    )
    // One customer, one chat per channel.
    const existing = state.conversations.find(
      (c) =>
        c.companyId === user.companyId &&
        c.customerId === customer.id &&
        c.channel === input.channel,
    )
    if (existing) {
      result = {
        ok: false,
        error: 'A conversation with this phone number already exists.',
        existingConversationId: existing.id,
      }
      return s
    }
    const conversation: Conversation = {
      id: uid('co'),
      companyId: user.companyId,
      customerId: customer.id,
      channel: input.channel,
      status: 'ai_working',
      controlMode: 'ai',
      initialContext: input.context?.trim() || null,
      unread: false,
      createdAt: now,
      lastMessageAt: now,
    }
    result = { ok: true, conversationId: conversation.id, customerReused: reused }
    return { ...state, conversations: [...state.conversations, conversation] }
  })
  return result
}

function patchConversation(
  s: AppState,
  id: ID,
  companyId: ID,
  patch: Partial<Conversation>,
): AppState {
  return {
    ...s,
    conversations: s.conversations.map((c) =>
      c.id === id && c.companyId === companyId ? { ...c, ...patch } : c,
    ),
  }
}

function appendMessage(
  s: AppState,
  conv: Conversation,
  sender: MessageSender,
  body: string,
  now: number,
): AppState {
  return {
    ...s,
    messages: [
      ...s.messages,
      { id: uid('m'), companyId: conv.companyId, conversationId: conv.id, sender, body, createdAt: now },
    ],
    conversations: s.conversations.map((c) =>
      c.id === conv.id ? { ...c, lastMessageAt: now } : c,
    ),
  }
}

function ownConversation(id: ID): Conversation | undefined {
  const user = currentUser()
  return getState().conversations.find((c) => c.id === id && c.companyId === user.companyId)
}

export function markRead(id: ID): void {
  const conv = ownConversation(id)
  if (!conv || !conv.unread) return
  updateState((s) => patchConversation(s, id, conv.companyId, { unread: false }))
}

export function setStatus(id: ID, status: ConversationStatus): void {
  const conv = ownConversation(id)
  if (!conv) return
  updateState((s) => patchConversation(s, id, conv.companyId, { status }))
}

export function setControl(id: ID, mode: ControlMode): void {
  const conv = ownConversation(id)
  if (!conv) return
  const now = Date.now()
  const note =
    mode === 'manager'
      ? `${currentUser().name} took over the conversation. The AI is paused.`
      : 'The conversation was handed back to the AI.'
  updateState((s) =>
    appendMessage(
      patchConversation(s, id, conv.companyId, {
        controlMode: mode,
        status: mode === 'manager' ? 'manager_handling' : 'ai_working',
      }),
      conv,
      'system',
      note,
      now,
    ),
  )
}

export function sendManagerMessage(id: ID, body: string): void {
  const conv = ownConversation(id)
  const text = body.trim()
  if (!conv || !text || conv.controlMode !== 'manager') return
  updateState((s) =>
    patchConversation(appendMessage(s, conv, 'manager', text, Date.now()), id, conv.companyId, {
      status: conv.status === 'closed' ? 'manager_handling' : conv.status,
    }),
  )
}

/**
 * Demo helper: pretends the customer wrote a message and, if the AI is in
 * control, schedules a canned AI reply. Removed once WhatsApp is connected.
 */
export function simulateCustomerMessage(id: ID, body: string): void {
  const conv = ownConversation(id)
  const text = body.trim()
  if (!conv || !text) return
  const companyId = conv.companyId

  updateState((s) =>
    patchConversation(appendMessage(s, conv, 'customer', text, Date.now()), id, companyId, {
      unread: true,
      status:
        conv.controlMode === 'ai' && conv.status !== 'needs_manager'
          ? 'ai_working'
          : conv.status,
    }),
  )

  if (conv.controlMode !== 'ai' || conv.status === 'needs_manager') return

  window.setTimeout(() => {
    const fresh = getState().conversations.find((c) => c.id === id && c.companyId === companyId)
    if (!fresh || fresh.controlMode !== 'ai') return
    const reply = demoAiReply(text)
    updateState((s) =>
      patchConversation(appendMessage(s, fresh, 'ai', reply.text, Date.now()), id, companyId, {
        status: reply.needsManager ? 'needs_manager' : 'waiting_customer',
      }),
    )
  }, 1400)
}
