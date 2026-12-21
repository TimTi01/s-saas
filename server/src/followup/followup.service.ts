import { Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import { AiError, DeepseekClient } from '../ai/deepseek.client.js'
import { AiReplyService } from '../ai/ai-reply.service.js'
import { buildFollowUpNote, buildHistory, buildSystemPrompt, parseFollowUp } from '../ai/prompt.js'
import { DEFAULT_FOLLOW_UP, type ConversationRow, type FollowUpConfig, type Id } from '../common/types.js'
import { sleep } from '../common/util.js'
import { env } from '../config/env.js'
import { ConversationsService } from '../conversations/conversations.service.js'
import { Scheduler } from '../scheduler/scheduler.service.js'
import { DataStore } from '../store/data-store.js'
import { WhatsappSessions } from '../whatsapp/whatsapp-sessions.service.js'
import { WhatsappGateway } from '../whatsapp/whatsapp.gateway.js'
import { decide } from './followup.logic.js'

/** At most this many sends per run, so that a backlog never turns into a burst of messages. */
const MAX_PER_RUN = 2

/**
 * Brings back customers who went silent: a short, personal message after 4 h, then 24 h, then 24 h
 * (set by the administrator), never more than one a day, only inside the sending window, and only
 * while it is still the AI's conversation. It stops as soon as the customer writes, asks to be left
 * alone, a manager takes over or the lead is closed.
 */
@Injectable()
export class FollowUpService implements OnModuleInit {
  private readonly log = new Logger('FollowUpService')
  private readonly dayFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: env.COMPANY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })

  constructor(
    private readonly store: DataStore,
    private readonly scheduler: Scheduler,
    private readonly ai: AiReplyService,
    private readonly deepseek: DeepseekClient,
    private readonly conversations: ConversationsService,
    private readonly whatsapp: WhatsappGateway,
    private readonly sessions: WhatsappSessions,
  ) {}

  onModuleInit(): void {
    this.scheduler.every('follow-ups', env.FOLLOW_UP_TICK_MS, () => this.tick())
  }

  async tick(): Promise<void> {
    const config = (await this.store.table('config').get('global'))?.followUp ?? DEFAULT_FOLLOW_UP
    if (!config.enabled || !this.deepseek.enabled) return

    const candidates = (await this.store.table('conversations').list()).filter(
      (c) =>
        c.controlMode === 'ai' &&
        c.status === 'waiting_customer' &&
        !!c.externalChatId &&
        !c.followUpOptOut &&
        !c.followUpDone,
    )
    let sent = 0
    for (const c of candidates) {
      if (sent >= MAX_PER_RUN) break
      try {
        if (await this.ai.exclusive(c.id, () => this.consider(c.id, config))) sent++
      } catch (err) {
        this.log.warn(`Follow-up for ${c.id} failed: ${(err as Error).message}`)
      }
    }
  }

  private async dropped(id: Id, why: string): Promise<false> {
    this.log.log(`No follow-up for ${id}: ${why}.`)
    await this.conversations.patch(id, { followUpDone: true })
    return false
  }

  /** Returns true when a follow-up was sent. Runs while no AI reply is in progress for the chat. */
  private async consider(id: Id, config: FollowUpConfig): Promise<boolean> {
    const conv = await this.store.table('conversations').get(id)
    if (!conv || conv.controlMode !== 'ai' || conv.status !== 'waiting_customer' || conv.followUpOptOut || conv.followUpDone) {
      return false
    }
    const chatId = conv.externalChatId
    if (!chatId) return false

    const messages = (await this.store.table('messages').list({ conversationId: id }))
      .filter((m) => m.sender !== 'system')
      .sort((a, b) => a.createdAt - b.createdAt)
    const last = messages[messages.length - 1]
    // We only follow up on our own unanswered message.
    if (!last || last.sender !== 'ai') return false

    const count = conv.followUpCount ?? 0
    if (count >= config.stepsHours.length) return this.dropped(id, 'all steps are used')

    const now = Date.now()
    const verdict = decide({
      now,
      lastMessageAt: last.createdAt,
      stepHours: config.stepsHours[count],
      lastFollowUpAt: conv.followUpAt ?? null,
      windowStart: config.windowStart,
      windowEnd: config.windowEnd,
      timeZone: env.COMPANY_TIMEZONE,
      maxOverdueMs: env.FOLLOW_UP_MAX_OVERDUE_MS,
    })
    if (verdict === 'wait') return false
    if (verdict === 'drop') return this.dropped(id, 'it was due long ago')

    if (await this.openWork(conv)) return this.dropped(id, 'the lead is closed')
    if (await this.sentToday(conv.companyId)) return false // the daily safety cap: try again tomorrow

    const session = await this.sessions.sessionOf(conv.companyId)
    if (!session) return false

    const [customer, settings] = await Promise.all([
      this.store.table('customers').get(conv.customerId),
      this.store.table('settings').get(conv.companyId),
    ])
    if (!customer || !settings) return false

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
            }),
          },
          ...buildHistory(messages),
          {
            role: 'user',
            content: buildFollowUpNote({
              step: count + 1,
              total: config.stepsHours.length,
              hoursSilent: (now - last.createdAt) / 3_600_000,
              customerName: customer.name,
            }),
          },
        ],
        conv.companyId,
      )
      answer = parseFollowUp(raw)
    } catch (err) {
      this.log.warn(`The AI could not write a follow-up (${err instanceof AiError ? err.message : (err as Error).message}).`)
      return false // tried again at the next run, until it is too late
    }
    if (!answer || answer.skip || !answer.reply.trim()) return this.dropped(id, 'the AI found nothing to follow up on')

    // The customer or a manager may have written while the model was thinking.
    const fresh = await this.store.table('conversations').get(id)
    const latest = (await this.store.table('messages').list({ conversationId: id }))
      .filter((m) => m.sender !== 'system')
      .sort((a, b) => a.createdAt - b.createdAt)
      .pop()
    if (!fresh || fresh.controlMode !== 'ai' || fresh.status !== 'waiting_customer' || latest?.id !== last.id) return false

    const text = answer.reply.trim().slice(0, 1000)
    await this.whatsapp.startTyping(session, chatId)
    await sleep(1500 + Math.floor(Math.random() * 2500))
    let externalId: string | null = null
    try {
      externalId = (await this.whatsapp.sendText(session, chatId, text)).id
    } catch (err) {
      await this.whatsapp.stopTyping(session, chatId)
      this.log.warn(`The follow-up could not be sent: ${(err as Error).message}`)
      return false
    }
    await this.whatsapp.stopTyping(session, chatId)

    await this.conversations.addMessage(conv, 'ai', text, { externalId, followUp: true })
    await this.conversations.patch(id, { followUpCount: count + 1, followUpAt: Date.now() })
    this.log.log(`Follow-up ${count + 1} of ${config.stepsHours.length} sent in ${id}.`)
    return true
  }

  /** True when the customer has leads and none of them is still open (all lost or sold). */
  private async openWork(conv: ConversationRow): Promise<boolean> {
    const leads = await this.store.table('leads').list({ customerId: conv.customerId })
    return leads.length > 0 && leads.every((l) => l.lost || l.stage === 'sale')
  }

  private async sentToday(companyId: Id): Promise<boolean> {
    const today = this.dayFmt.format(new Date())
    const messages = await this.store.table('messages').list({ companyId })
    const count = messages.filter((m) => m.followUp && this.dayFmt.format(new Date(m.createdAt)) === today).length
    return count >= env.FOLLOW_UP_DAILY_CAP
  }
}
