import { api, ApiError } from '@/api/client'
import { patchSnapshot, refresh } from '@/data/store'
import type { Channel, ControlMode, ConversationStatus, ID } from '@/data/types'
import { t } from '@/i18n'

export type CreateConversationResult =
  | { ok: true; conversationId: ID; customerReused: boolean }
  | { ok: false; error: string; existingConversationId?: ID }

export interface CreateConversationInput {
  phone: string
  channel: Channel
  name?: string
  context?: string
}

export async function createConversation(
  input: CreateConversationInput,
): Promise<CreateConversationResult> {
  try {
    const result = await api<{ conversationId: ID; customerReused: boolean }>('POST', '/conversations', {
      phone: input.phone,
      channel: input.channel,
      name: input.name?.trim() || undefined,
      context: input.context?.trim() || undefined,
    })
    await refresh(true)
    return { ok: true, ...result }
  } catch (err) {
    if (err instanceof ApiError) {
      const existing = (err.body as { existingConversationId?: ID } | null)?.existingConversationId
      return { ok: false, error: err.message, existingConversationId: existing }
    }
    throw err
  }
}

/** Marks a chat as read. Shown at once, confirmed by the server in the background. */
export async function markRead(id: ID): Promise<void> {
  patchSnapshot((s) => ({
    ...s,
    conversations: s.conversations.map((c) => (c.id === id ? { ...c, unread: false } : c)),
  }))
  try {
    await api('POST', `/conversations/${id}/read`)
  } catch {
    // Not critical: the next refresh restores the real state.
  }
}

export async function setStatus(id: ID, status: ConversationStatus): Promise<void> {
  patchSnapshot((s) => ({
    ...s,
    conversations: s.conversations.map((c) => (c.id === id ? { ...c, status } : c)),
  }))
  try {
    await api('PUT', `/conversations/${id}/status`, { status })
  } finally {
    await refresh(true)
  }
}

/** Manager takes the chat over from the AI, or hands it back. */
export async function setControl(id: ID, mode: ControlMode): Promise<void> {
  try {
    await api('PUT', `/conversations/${id}/control`, { mode })
  } finally {
    await refresh(true)
  }
}

/** Sends a message to the customer through WhatsApp. Throws if it could not be sent. */
export async function sendManagerMessage(id: ID, text: string): Promise<void> {
  await api('POST', `/conversations/${id}/messages`, { text })
  await refresh(true)
}

/** Sends a photo, video or file (up to 16 MB) with an optional caption. */
export async function sendManagerAttachment(id: ID, file: File, caption: string): Promise<void> {
  let res: Response
  try {
    res = await fetch(`/api/conversations/${id}/attachments`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'X-Filename': encodeURIComponent(file.name),
        'X-Caption': encodeURIComponent(caption),
      },
      body: file,
    })
  } catch {
    throw new ApiError(t('Cannot reach the server. Check your connection.'), 0, null)
  }
  if (!res.ok) {
    let message = res.status === 413 ? t('The file is larger than 16 MB.') : t('Could not send the file ({n}).', { n: res.status })
    try {
      const data = (await res.json()) as { message?: unknown }
      if (typeof data.message === 'string') message = data.message
    } catch {
      // keep the default message
    }
    throw new ApiError(message, res.status, null)
  }
  await refresh(true)
}
