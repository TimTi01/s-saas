import { useEffect, useState } from 'react'
import { api } from '@/api/client'
import { refresh } from '@/data/store'
import type { ConversationSummary } from '@/data/types'
import { useRequiredTenant } from '@/hooks/useTenant'
import { currentLang } from '@/i18n'

/**
 * The AI overview of a chat. Asking for it makes the server write a new one only if the chat has
 * changed since the last one, so opening a chat again costs nothing. What was saved is shown at once.
 */
export function useSummary(conversationId: string | undefined, enabled: boolean): {
  summary: ConversationSummary | undefined
  loading: boolean
} {
  const { conversations, messages } = useRequiredTenant()
  const summary = conversations.find((c) => c.id === conversationId)?.summary
  const [loading, setLoading] = useState(false)
  // A new customer or AI message makes the overview outdated (and a brand new chat has none yet).
  const lastId = messages
    .filter((m) => m.conversationId === conversationId && m.sender !== 'system')
    .reduce<{ id: string; at: number } | null>((a, m) => (!a || m.createdAt >= a.at ? { id: m.id, at: m.createdAt } : a), null)?.id

  useEffect(() => {
    if (!conversationId || !enabled) return
    let cancelled = false
    setLoading(true)
    api('POST', `/conversations/${conversationId}/summary`, { lang: currentLang() })
      .then(() => refresh(true))
      .catch(() => undefined) // the saved overview, if any, stays on screen
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [conversationId, enabled, lastId])

  return { summary, loading }
}
