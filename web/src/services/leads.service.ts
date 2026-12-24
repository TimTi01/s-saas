import { api, ApiError } from '@/api/client'
import { patchSnapshot, refresh } from '@/data/store'
import type { ID, StageId } from '@/data/types'

export interface CreateLeadInput {
  name: string
  phone: string
  /** What was discussed before, e.g. a phone call. Passed to the AI as context. */
  notes?: string
  /** The AI leads the chat and writes the first message. Off: a manager talks to the customer. */
  aiStarts: boolean
}

export type CreateLeadResult =
  | { ok: true; leadId: ID; conversationId: ID }
  | { ok: false; error: string }

export async function createLead(input: CreateLeadInput): Promise<CreateLeadResult> {
  try {
    const result = await api<{ leadId: ID; conversationId: ID }>('POST', '/leads', {
      name: input.name.trim(),
      phone: input.phone,
      notes: input.notes?.trim() || undefined,
      aiStarts: input.aiStarts,
    })
    // The first message takes a few seconds to write; it appears in the chat by itself.
    if (input.aiStarts) {
      api('POST', `/conversations/${result.conversationId}/ai-start`).catch(() => undefined)
    }
    await refresh(true)
    return { ok: true, ...result }
  } catch (err) {
    if (err instanceof ApiError) return { ok: false, error: err.message }
    throw err
  }
}

/** Moves a lead to another stage. The card jumps at once; if the server refuses, it jumps back. */
export async function moveLead(id: ID, stage: StageId): Promise<void> {
  patchSnapshot((s) => ({
    ...s,
    leads: s.leads.map((l) => (l.id === id ? { ...l, stage } : l)),
  }))
  try {
    await api('PUT', `/leads/${id}/stage`, { stage })
  } finally {
    await refresh(true)
  }
}

export async function markLeadLost(id: ID): Promise<void> {
  try {
    await api('POST', `/leads/${id}/lost`)
  } finally {
    await refresh(true)
  }
}

export async function reopenLead(id: ID): Promise<void> {
  try {
    await api('POST', `/leads/${id}/reopen`)
  } finally {
    await refresh(true)
  }
}
