import { Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import type { ConversationRow, Id } from '../common/types.js'
import { KeyedMutex, sleep } from '../common/util.js'
import { getTimezone } from '../config/timezone.js'
import { env } from '../config/env.js'
import { ConversationsService } from '../conversations/conversations.service.js'
import { LeadsService } from '../leads/leads.service.js'
import { Scheduler } from '../scheduler/scheduler.service.js'
import { DataStore } from '../store/data-store.js'
import { NotificationsService } from '../notifications/notifications.service.js'
import { WhatsappSessions } from '../whatsapp/whatsapp-sessions.service.js'
import { WhatsappGateway } from '../whatsapp/whatsapp.gateway.js'
import { AiError, DeepseekClient } from './deepseek.client.js'
import { customerAsksForPerson, replyPromisesPerson } from './handoff.js'
import { buildHistory, buildOpeningNote, buildSystemPrompt, parseAiAnswer, parseOpening } from './prompt.js'

/** A message that probably continues in the next one: a fragment, a dangling word, a bare photo. */
export function looksUnfinished(text: string): boolean {
  const t = text.trim()
  if (/^\[[^\]]+\]$/.test(t)) return true // a photo or voice message, usually followed by an explanation
  if (/[?!.]$/.test(t) && !/\.\.\.$/.test(t)) return false
  if (/(,|:|;|-|–|—|…|\.\.\.)$/.test(t)) return true
  if (/(^|\s)(и|а|но|что|чтобы|если|или|на|в|с|по|для|про|про|как|and|but|or|to|for|with|about|that|because)$/i.test(t)) return true
  return t.length < 40
}

/** The AI answers only while it is in control and nobody has asked for a manager. */
export function aiShouldAnswer(conv: ConversationRow): boolean {
  return conv.controlMode === 'ai' && conv.status !== 'needs_manager'
}

const HOUR_MS = 60 * 60 * 1000

@Injectable()
export class AiReplyService implements OnModuleInit {
  private readonly log = new Logger('AiReplyService')
  private readonly timers = new Map<Id, NodeJS.Timeout>()
  private readonly mutex = new KeyedMutex()
  private readonly plans = new Map<Id, number>()

  constructor(
    private readonly store: DataStore,
    private readonly deepseek: DeepseekClient,
    private readonly conversations: ConversationsService,
    private readonly leads: LeadsService,
    private readonly whatsapp: WhatsappGateway,
    private readonly sessions: WhatsappSessions,
    private readonly notifications: NotificationsService,
    private readonly scheduler: Scheduler,
  ) {}

  onModuleInit(): void {
    // After the hourly limit the AI continues on its own; nobody has to remember to switch it on.
    this.scheduler.every('ai-resume', 30_000, () => this.resumePaused())
  }

  /** Chats whose hourly limit has run out: let the AI answer the customer who has been waiting. */
  async resumePaused(): Promise<void> {
    const now = Date.now()
    const paused = (await this.store.table('conversations').list()).filter((c) => c.aiPausedUntil && c.aiPausedUntil <= now)
    for (const conv of paused) {
      await this.conversations.patch(conv.id, { aiPausedUntil: null })
      if (aiShouldAnswer(conv) && !!conv.externalChatId) this.schedule(conv.id)
    }
  }

  /**
   * Waits for the customer to finish the thought (people often send it in several short
   * messages), then answers once. Every new message restarts the wait; it is longer when
   * the last message looks unfinished, and capped so a chatty customer is still answered.
   */
  schedule(conversationId: Id): void {
    this.cancel(conversationId)
    const token = (this.plans.get(conversationId) ?? 0) + 1
    this.plans.set(conversationId, token)
    void this.plan(conversationId, token).catch((err) =>
      this.log.error(`Scheduling failed: ${(err as Error).message}`),
    )
  }

  private async plan(conversationId: Id, token: number): Promise<void> {
    const messages = (await this.store.table('messages').list({ conversationId }))
      .filter((m) => m.sender !== 'system')
      .sort((a, b) => a.createdAt - b.createdAt)
    // The customer's messages since the last answer.
    const pending: typeof messages = []
    for (let i = messages.length - 1; i >= 0 && messages[i].sender === 'customer'; i--) {
      pending.unshift(messages[i])
    }
    const last = pending[pending.length - 1]
    const wait = env.AI_DEBOUNCE_MS + (last && looksUnfinished(last.body) ? env.AI_WAIT_MORE_MS : 0)
    const sinceFirst = pending.length ? Date.now() - pending[0].createdAt : 0
    const delay = Math.max(1000, Math.min(wait, env.AI_MAX_WAIT_MS - sinceFirst))

    // A newer message may have restarted the plan while we were reading.
    if (this.plans.get(conversationId) !== token) return
    const timer = setTimeout(() => {
      this.timers.delete(conversationId)
      void this.mutex
        .run(conversationId, () => this.reply(conversationId))
        .catch((err) => this.log.error(`Reply failed: ${(err as Error).message}`))
    }, delay)
    this.timers.set(conversationId, timer)
  }

  /** Runs work on a conversation one task at a time, together with the AI replies. */
  exclusive<T>(conversationId: Id, work: () => Promise<T>): Promise<T> {
    return this.mutex.run(conversationId, work)
  }

  cancel(conversationId: Id): void {
    this.plans.set(conversationId, (this.plans.get(conversationId) ?? 0) + 1)
    const t = this.timers.get(conversationId)
    if (t) clearTimeout(t)
    this.timers.delete(conversationId)
  }

  /** True when something newer than the message we answer has arrived in the chat. */
  private async customerWroteAgain(conversationId: Id, answeredId: Id): Promise<boolean> {
    const messages = await this.store.table('messages').list({ conversationId })
    const last = messages
      .filter((m) => m.sender !== 'system')
      .sort((a, b) => a.createdAt - b.createdAt)
      .pop()
    return !!last && last.id !== answeredId
  }

  /** The hourly limit is reached: the AI stays quiet until the oldest counted reply is an hour old. */
  private async pauseForLimit(conv: ConversationRow, until: number): Promise<void> {
    await this.conversations.patch(conv.id, { aiPausedUntil: until, unread: true })
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: getTimezone(), hour: '2-digit', minute: '2-digit' }).format(until)
    await this.conversations.addMessage(
      conv,
      'system',
      `The AI reached its limit of ${env.AI_MAX_REPLIES_PER_HOUR} replies per hour and is paused until ${time}. It will continue by itself; you can also take over the chat.`,
    )
    await this.notifications.notify(conv.companyId, {
      kind: 'error',
      title: 'The AI is paused for a while',
      body: `Hourly limit reached. It continues at ${time}, or take over the chat.`,
      conversationId: conv.id,
    })
  }

  /** The AI cannot continue because of a problem: a person must step in. */
  private async handOver(conv: ConversationRow, note: string): Promise<void> {
    await this.conversations.patch(conv.id, { status: 'needs_manager', unread: true })
    await this.conversations.addMessage(conv, 'system', note)
    await this.notifications.notify(conv.companyId, {
      kind: 'error',
      title: 'The AI could not continue a chat',
      body: note,
      conversationId: conv.id,
    })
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

    const [customer, settings, allMessages, ownLeads] = await Promise.all([
      this.store.table('customers').get(conv.customerId),
      this.store.table('settings').get(conv.companyId),
      this.store.table('messages').list({ conversationId: id }),
      this.store.table('leads').list({ companyId: conv.companyId, customerId: conv.customerId }),
    ])
    const openLead = ownLeads.filter((l) => !l.lost).sort((a, b) => b.createdAt - a.createdAt)[0]
    if (!customer || !settings) return
    const messages = allMessages.sort((a, b) => a.createdAt - b.createdAt)
    // Answer only when the customer wrote last. Never two AI messages in a row.
    const lastVisible = [...messages].reverse().find((m) => m.sender !== 'system')
    if (!lastVisible || lastVisible.sender !== 'customer') return

    // Cost and loop guard: at most AI_MAX_REPLIES_PER_HOUR replies per hour. Replies before the
    // last step of a manager do not count, and the pause ends by itself.
    const now = Date.now()
    if (conv.aiPausedUntil && conv.aiPausedUntil > now) return
    const windowStart = Math.max(now - HOUR_MS, conv.aiQuotaResetAt ?? 0)
    const recentAi = messages.filter((m) => m.sender === 'ai' && m.createdAt > windowStart)
    if (recentAi.length >= env.AI_MAX_REPLIES_PER_HOUR) {
      await this.pauseForLimit(conv, recentAi[0].createdAt + HOUR_MS)
      return
    }
    if (conv.aiPausedUntil) conv = await this.conversations.patch(id, { aiPausedUntil: null })

    await this.whatsapp.sendSeen(session, chatId)
    await this.whatsapp.startTyping(session, chatId)

    let answer
    try {
      const raw = await this.deepseek.completeJson(
        [
        {
          role: 'system',
          content: buildSystemPrompt({
            settings,
            initialContext: conv.initialContext,
            customerName: customer.name,
            now: new Date(),
            leadStage: openLead?.stage ?? null,
          }),
        },
        ...buildHistory(messages),
      ],
      conv.companyId,
      )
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

    // The customer kept writing while the model was thinking: this answer would miss the
    // rest of the thought. Drop it; the new message already scheduled a fresh answer.
    if (await this.customerWroteAgain(id, lastVisible.id)) {
      await this.whatsapp.stopTyping(session, chatId)
      return
    }

    const text = answer.reply.trim().slice(0, 1500)
    // Typing time that looks human.
    await sleep(Math.min(5000, 700 + text.length * 30) + Math.floor(Math.random() * 800))
    if (await this.customerWroteAgain(id, lastVisible.id)) {
      await this.whatsapp.stopTyping(session, chatId)
      return
    }

    let externalId: string | null = null
    try {
      externalId = (await this.whatsapp.sendText(session, chatId, text)).id
    } catch (err) {
      await this.whatsapp.stopTyping(session, chatId)
      await this.handOver(conv, `The AI reply could not be sent through WhatsApp: ${(err as Error).message}`)
      return
    }
    await this.whatsapp.stopTyping(session, chatId)

    // Who acts next? The model says so twice (handoff, next_actor); the words of the AI and of the
    // customer are a safety net for the case when it forgets to.
    // The customer's messages since the last message of the AI or a manager.
    const customerLines: string[] = []
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]
      if (m.sender === 'system') continue
      if (m.sender !== 'customer') break
      customerLines.unshift(m.body)
    }
    const customerWords = customerLines.join('\n')
    const modelSaysManager = answer.handoff || answer.next_actor === 'manager'
    const wordsSayManager = replyPromisesPerson(text) || customerAsksForPerson(customerWords)
    const toManager = modelSaysManager || wordsSayManager
    if (!modelSaysManager && wordsSayManager) {
      this.log.warn(`Chat ${id}: the AI reply or the customer asks for a person, but the model did not mark a hand-over. Handing over.`)
    }
    if (toManager) answer.handoff_reason = answer.handoff_reason ?? (customerAsksForPerson(customerWords) ? 'question' : 'other')

    await this.conversations.addMessage(conv, 'ai', text, { externalId })
    await this.conversations.patch(id, {
      status: toManager ? 'needs_manager' : 'waiting_customer',
      ...(toManager ? { unread: true } : {}),
    })

    if (toManager) {
      await this.notifications.notify(conv.companyId, {
        kind: 'handover',
        title: 'A customer needs a manager',
        body: answer.handoff_reason ? `Reason: ${answer.handoff_reason}` : text.slice(0, 140),
        conversationId: conv.id,
      })
      await this.conversations.addMessage(
        conv,
        'system',
        `The AI handed this chat over to a manager${answer.handoff_reason ? ` (${answer.handoff_reason})` : ''}.`,
      )
      if (answer.handoff_reason === 'calculation') {
        await this.leads.advanceByAi(conv.companyId, conv.customerId, 'calculation')
      }
    }
    // The deal board follows the conversation.
    // The customer has answered, so the lead cannot still be "new" even when the model left it out.
    const stage = answer.lead_stage ?? (openLead?.stage === 'new_lead' ? 'qualification' : null)
    this.log.log(`stage: model ${answer.lead_stage ?? 'none'}, current ${openLead?.stage ?? 'no lead'}`)
    if (stage) {
      await this.leads
        .aiSetStage(conv.companyId, conv.customerId, stage)
        .catch((err) => this.log.warn(`Could not move the lead of ${id}: ${(err as Error).message}`))
    }
  }

  /**
   * The first message of a conversation that a manager has just created and left to the AI.
   * Personal when the manager wrote a background note, a short greeting otherwise.
   */
  openConversation(conversationId: Id): Promise<void> {
    return this.mutex.run(conversationId, () => this.open(conversationId))
  }

  private async open(id: Id): Promise<void> {
    const conv = await this.store.table('conversations').get(id)
    if (!conv || !aiShouldAnswer(conv)) return
    const existing = await this.store.table('messages').list({ conversationId: id })
    if (existing.some((m) => m.sender !== 'system')) return

    if (!this.deepseek.enabled) {
      await this.handOver(conv, 'The AI is not configured (no DeepSeek key). A manager should reply.')
      return
    }
    const [customer, settings] = await Promise.all([
      this.store.table('customers').get(conv.customerId),
      this.store.table('settings').get(conv.companyId),
    ])
    if (!customer || !settings) return

    try {
      const session = await this.sessions.sessionOf(conv.companyId)
      if (!session) throw new AiError('WhatsApp is not connected.', false)
      const raw = await this.deepseek.completeJson(
        [
          {
            role: 'system',
            content: buildSystemPrompt({ settings, initialContext: conv.initialContext, customerName: customer.name, now: new Date() }),
          },
          { role: 'user', content: buildOpeningNote({ hasContext: !!conv.initialContext?.trim(), customerName: customer.name }) },
        ],
        conv.companyId,
      )
      const text = parseOpening(raw)?.slice(0, 1500)
      if (!text) throw new AiError('The model returned an unusable answer.', false)
      const chatId = await this.conversations.chatIdFor(conv)
      const sent = await this.whatsapp.sendText(session, chatId, text)
      await this.conversations.addMessage(conv, 'ai', text, { externalId: sent.id })
      await this.conversations.patch(id, { status: 'waiting_customer' })
    } catch (err) {
      const reason = (err as Error).message
      this.log.warn(`First message of ${id} was not sent: ${reason}`)
      await this.handOver(conv, `The first message could not be sent (${reason}). A manager should write to the customer.`)
    }
  }
}
