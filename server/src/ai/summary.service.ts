import { Injectable, Logger } from '@nestjs/common'
import type { ConversationSummary, Id } from '../common/types.js'
import { KeyedMutex } from '../common/util.js'
import { ConversationsService } from '../conversations/conversations.service.js'
import { DataStore } from '../store/data-store.js'
import { DeepseekClient } from './deepseek.client.js'
import { buildSummaryPrompt, parseSummary } from './prompt.js'

/** A fresh overview is kept for this long even if a message arrived, so reopening a chat costs nothing. */
const KEEP_FRESH_MS = 2 * 60 * 1000
/** Only the most recent part of a long chat is sent to the model. */
const MAX_LINES = 80

/**
 * The overview of a chat for managers. It is written when a manager opens the chat, not on every
 * message, and only when the chat has changed since the last one: that keeps the cost to a few
 * short requests per chat.
 */
@Injectable()
export class SummaryService {
  private readonly log = new Logger('SummaryService')
  private readonly mutex = new KeyedMutex()

  constructor(
    private readonly store: DataStore,
    private readonly deepseek: DeepseekClient,
    private readonly conversations: ConversationsService,
  ) {}

  async forManager(companyId: Id, conversationId: Id, lang: 'en' | 'ru'): Promise<ConversationSummary | null> {
    await this.conversations.getOwn(companyId, conversationId)
    return this.mutex.run(conversationId, () => this.build(conversationId, lang))
  }

  private async build(id: Id, lang: 'en' | 'ru'): Promise<ConversationSummary | null> {
    const conv = await this.store.table('conversations').get(id)
    if (!conv) return null
    const messages = (await this.store.table('messages').list({ conversationId: id }))
      .filter((m) => m.sender !== 'system')
      .sort((a, b) => a.createdAt - b.createdAt)
    const last = messages[messages.length - 1]
    const old = conv.summary ?? null
    if (!last || messages.length < 2) return old
    if (old && old.lang === lang) {
      if (old.upToMessageId === last.id) return old
      if (Date.now() - old.at < KEEP_FRESH_MS) return old
    }
    if (!this.deepseek.enabled) return old

    const [settings, customer] = await Promise.all([
      this.store.table('settings').get(conv.companyId),
      this.store.table('customers').get(conv.customerId),
    ])
    const who: Record<string, string> = { customer: 'Customer', ai: 'AI assistant', manager: 'Manager' }
    const transcript = messages
      .slice(-MAX_LINES)
      .map((m) => `${who[m.sender] ?? m.sender}: ${m.body}`)
      .join('\n')
    try {
      const raw = await this.deepseek.completeJson(
        [
          { role: 'system', content: buildSummaryPrompt({ companyName: settings?.companyName ?? '', lang, initialContext: conv.initialContext }) },
          { role: 'user', content: `Customer: ${customer?.name ?? 'unknown'}\n\nChat:\n${transcript}` },
        ],
        conv.companyId,
        1000,
      )
      const parsed = parseSummary(raw)
      if (!parsed) throw new Error(`unusable answer: ${raw.replace(/\s+/g, ' ').slice(0, 200)}`)
      const summary: ConversationSummary = { ...parsed, lang, upToMessageId: last.id, at: Date.now() }
      await this.conversations.patch(id, { summary })
      return summary
    } catch (err) {
      this.log.warn(`Overview of ${id} failed: ${(err as Error).message}`)
      return old
    }
  }
}
