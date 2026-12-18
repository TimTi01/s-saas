import { getState, updateState } from '@/data/store'
import type { Actor, AppState, ID, Lead, LeadEvent, StageId } from '@/data/types'
import { validatePhone } from '@/lib/phone'
import { currentUser, uid, upsertCustomer } from './session'

export interface CreateLeadInput {
  name: string
  phone: string
  description: string
  value?: number | null
  /** What was discussed before, e.g. a phone call. Passed to the AI as context. */
  notes?: string
}

export type CreateLeadResult =
  | { ok: true; leadId: ID; conversationId: ID }
  | { ok: false; error: string }

function userActor(): Actor {
  return { type: 'user', name: currentUser().name }
}

function event(
  companyId: ID,
  leadId: ID,
  kind: LeadEvent['kind'],
  fromStage: StageId | null,
  toStage: StageId | null,
  by: Actor,
  at: number,
): LeadEvent {
  return { id: uid('le'), companyId, leadId, kind, fromStage, toStage, at, by }
}

/**
 * Creates a lead together with its customer and chat (reusing them when the
 * phone number is already known). The notes become the AI's starting context.
 */
export function createLead(input: CreateLeadInput): CreateLeadResult {
  const phoneError = validatePhone(input.phone)
  if (phoneError) return { ok: false, error: phoneError }
  if (!input.name.trim()) return { ok: false, error: 'Customer name is required.' }
  if (!input.description.trim()) return { ok: false, error: 'Describe what the customer needs.' }

  const user = currentUser()
  const now = Date.now()
  const notes = input.notes?.trim() || null
  let out: CreateLeadResult = { ok: false, error: 'Unknown error.' }

  updateState((s) => {
    const up = upsertCustomer(s, user.companyId, input.phone, input.name.trim(), now)
    let state: AppState = up.state
    const customer = up.customer

    let conversation = state.conversations.find(
      (c) => c.companyId === user.companyId && c.customerId === customer.id && c.channel === 'whatsapp',
    )
    if (conversation) {
      if (notes) {
        const merged = conversation.initialContext ? `${conversation.initialContext}\n\n${notes}` : notes
        const updated = { ...conversation, initialContext: merged }
        conversation = updated
        state = {
          ...state,
          conversations: state.conversations.map((c) => (c.id === updated.id ? updated : c)),
        }
      }
    } else {
      conversation = {
        id: uid('co'),
        companyId: user.companyId,
        customerId: customer.id,
        channel: 'whatsapp',
        status: 'ai_working',
        controlMode: 'ai',
        initialContext: notes,
        unread: false,
        createdAt: now,
        lastMessageAt: now,
      }
      state = { ...state, conversations: [...state.conversations, conversation] }
    }

    const lead: Lead = {
      id: uid('ld'),
      companyId: user.companyId,
      customerId: customer.id,
      conversationId: conversation.id,
      stage: 'new_lead',
      description: input.description.trim(),
      value: input.value ?? null,
      lost: false,
      createdAt: now,
    }
    out = { ok: true, leadId: lead.id, conversationId: conversation.id }
    return {
      ...state,
      leads: [...state.leads, lead],
      leadEvents: [
        ...state.leadEvents,
        event(user.companyId, lead.id, 'created', null, 'new_lead', userActor(), now),
      ],
    }
  })
  return out
}

function ownLead(id: ID): Lead | undefined {
  const user = currentUser()
  return getState().leads.find((l) => l.id === id && l.companyId === user.companyId)
}

/** Moves a lead to another stage and records the change in its history. */
export function moveLead(id: ID, stage: StageId): void {
  const lead = ownLead(id)
  if (!lead || lead.stage === stage || lead.lost) return
  const now = Date.now()
  const ev = event(lead.companyId, id, 'stage_changed', lead.stage, stage, userActor(), now)
  updateState((s) => ({
    ...s,
    leads: s.leads.map((l) => (l.id === id ? { ...l, stage } : l)),
    leadEvents: [...s.leadEvents, ev],
  }))
}

export function markLeadLost(id: ID): void {
  const lead = ownLead(id)
  if (!lead || lead.lost) return
  const ev = event(lead.companyId, id, 'marked_lost', lead.stage, null, userActor(), Date.now())
  updateState((s) => ({
    ...s,
    leads: s.leads.map((l) => (l.id === id ? { ...l, lost: true } : l)),
    leadEvents: [...s.leadEvents, ev],
  }))
}

export function reopenLead(id: ID): void {
  const lead = ownLead(id)
  if (!lead || !lead.lost) return
  const ev = event(lead.companyId, id, 'reopened', null, lead.stage, userActor(), Date.now())
  updateState((s) => ({
    ...s,
    leads: s.leads.map((l) => (l.id === id ? { ...l, lost: false } : l)),
    leadEvents: [...s.leadEvents, ev],
  }))
}
