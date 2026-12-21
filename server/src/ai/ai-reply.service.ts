import { Injectable, Logger } from '@nestjs/common'
import type { ConversationRow, Id } from '../common/types.js'
import { KeyedMutex, sleep } from '../common/util.js'
import { env } from '../config/env.js'
import { ConversationsService } from '../conversations/conversations.service.js'
import { LeadsService } from '../leads/leads.service.js'
import { DataStore } from '../store/data-store.js'
import { WhatsappSessions } from '../whatsapp/whatsapp-sessions.service.js'
import { WhatsappGateway } from '../whatsapp/whatsapp.gateway.js'
import { AiError, DeepseekClient } from './deepseek.client.js'
import { buildHistory, buildSystemPrompt, parseAiAnswer } from './prompt.js'

/** The AI answers only while it is in control and nobody has asked for a manager. */
export function aiShouldAnswer(conv: ConversationRow): boolean {
  return conv.controlMode === 'ai' && conv.status !== 'needs_manager'
}

@Injectable()
export class AiReplyService {
  private readonly log = new Logger('AiReplyService')
  private readonly timers = new Map<Id, NodeJS.Timeout>()
  private readonly mutex = new KeyedMutex()

  constructor(
    private readonly store: DataStore,
    private readonly deepseek: DeepseekClient,
    private readonly conversations: ConversationsService,
    private readonly leads: LeadsService,
    private readonly whatsapp: WhatsappGateway,
    private readonly sessions: WhatsappSessions,
  ) {}

  /**
   * Waits a few seconds for the customer to finish typing (people often send
   * several short messages in a row), then answers once.
   */
  schedule(conversationId: Id): void {
    this.cancel(conversationId)
    const timer = setTimeout(() => {
      this.timers.delete(conversationId)
      void this.mutex
        .run(conversationId, () => this.reply(conversationId))
        .catch((err) => this.log.error(`Reply failed: ${(err as Error).message}`))
    }, env.AI_DEBOUNCE_MS)
    this.timers.set(conversationId, timer)
  }

  cancel(conversationId: Id): void {
    const t = this.timers.get(conversationId)
    if (t) clearTimeout(t)
    this.timers.delete(conversationId)
  }

  private async handOver(conv: ConversationRow, note: string): Promise<void> {
    await this.conversations.patch(conv.id, { status: 'needs_manager', unread: true })
    await this.conversations.addMessage(conv, 'system', note)
  }

  private async reply(id: Id): Promise<void> {
    let conv = await this.store.table('conversations').get(id)
    if (!conv || !aiShouldAnswer(conv) || !conv.externalChatId) return
    const chatId = conv.externalChatId
    const session = await this.sessions.sessionOf(conv.companyId)
    if (!session) {
      await this.handOver(conv, 'WhatsApp is not connected, so the AI cannot reply. A manager should check the connection in Settings.')
      return
    }

    if (!this.deepseek.enabled) {
      await this.handOver(conv, 'The AI is not configured (no DeepSeek key). A manager should reply.')
      return
    }

    const [customer, settings, allMessages] = await Promise.all([
      this.store.table('customers').get(conv.customerId),
      this.store.table('settings').get(conv.companyId),
      this.store.table('messages').list({ conversationId: id }),
    ])
    if (!customer || !settings) return
    const messages = allMessages.sort((a, b) => a.createdAt - b.createdAt)

    // Cost and loop guard.
    const hourAgo = Date.now() - 60 * 60 * 1000
    const recentAi = messages.filter((m) => m.sender === 'ai' && m.createdAt > hourAgo).length
    if (recentAi >= env.AI_MAX_REPLIES_PER_HOUR) {
      await this.handOver(
        conv,
        `The AI sent ${recentAi} replies in the last hour and was paused as a precaution. A manager should check this chat.`,
      )
      return
    }

    await this.whatsapp.sendSeen(session, chatId)
    await this.whatsapp.startTyping(session, chatId)

    let answer
    try {
      const raw = await this.deepseek.completeJson([
        {
          role: 'system',
          content: buildSystemPrompt({
            settings,
            initialContext: conv.initialContext,
            customerName: customer.name,
            now: new Date(),
          }),
        },
        ...buildHistory(messages),
      ])
      answer = parseAiAnswer(raw)
      if (!answer || !answer.reply.trim()) throw new AiError('The model returned an unusable answer.', false)
    } catch (err) {
      await this.whatsapp.stopTyping(session, chatId)
      const reason = err instanceof AiError ? err.message : (err as Error).message
      this.log.warn(`AI unavailable for ${id}: ${reason}`)
      conv = (await this.store.table('conversations').get(id)) ?? conv
      await this.handOver(conv, `The AI could not answer (${reason}). A manager should reply.`)
      return
    }

    // A manager may have taken over while the model was thinking.
    conv = (await this.store.table('conversations').get(id)) ?? conv
    if (!aiShouldAnswer(conv)) {
      await this.whatsapp.stopTyping(session, chatId)
      return
    }

    const text = answer.reply.trim().slice(0, 1500)
    // Typing time that looks human.
    await sleep(Math.min(5000, 700 + text.length * 30) + Math.floor(Math.random() * 800))

    let externalId: string | null = null
    try {
      externalId = (await this.whatsapp.sendText(session, chatId, text)).id
    } catch (err) {
      await this.whatsapp.stopTyping(session, chatId)
      await this.handOver(conv, `The AI reply could not be sent through WhatsApp: ${(err as Error).message}`)
      return
    }
    await this.whatsapp.stopTyping(session, chatId)

    await this.conversations.addMessage(conv, 'ai', text, { externalId })
    await this.conversations.patch(id, {
      status: answer.handoff ? 'needs_manager' : 'waiting_customer',
      ...(answer.handoff ? { unread: true } : {}),
    })

    if (answer.handoff) {
      await this.conversations.addMessage(
        conv,
        'system',
        `The AI handed this chat over to a manager${answer.handoff_reason ? ` (${answer.handoff_reason})` : ''}.`,
      )
      if (answer.handoff_reason === 'calculation') {
        await this.leads.advanceByAi(conv.companyId, conv.customerId, 'calculation')
      }
    }
  }
}
