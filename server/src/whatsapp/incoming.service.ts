import { Injectable, Logger } from '@nestjs/common'
import { z } from 'zod'
import { AiReplyService, aiShouldAnswer } from '../ai/ai-reply.service.js'
import type { ConversationRow, CustomerRow, Id, MediaRef } from '../common/types.js'
import { KeyedMutex, newId } from '../common/util.js'
import { env } from '../config/env.js'
import { ConversationsService } from '../conversations/conversations.service.js'
import { CustomersService } from '../customers/customers.service.js'
import { MEDIA_LABEL, MediaService } from '../media/media.service.js'
import { DataStore } from '../store/data-store.js'
import { WhatsappGateway } from './whatsapp.gateway.js'

const payloadSchema = z
  .object({
    id: z.string(),
    timestamp: z.number().optional(),
    from: z.string().optional(),
    to: z.string().nullish(),
    fromMe: z.boolean().optional(),
    source: z.string().optional(),
    body: z.string().nullish(),
    hasMedia: z.boolean().optional(),
    media: z
      .object({
        url: z.string().nullish(),
        mimetype: z.string().nullish(),
        filename: z.string().nullish(),
      })
      .passthrough()
      .nullish(),
    isGroupStatus: z.boolean().optional(),
    _data: z
      .object({
        key: z
          .object({ remoteJid: z.string().optional(), remoteJidAlt: z.string().optional() })
          .passthrough()
          .optional(),
        pushName: z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough()

const eventSchema = z
  .object({
    event: z.string(),
    session: z.string(),
    payload: payloadSchema.optional(),
  })
  .passthrough()

const PHONE_JID = /@(c\.us|s\.whatsapp\.net)$/
const IGNORED_JID = /@(g\.us|broadcast|newsletter)$/

const ATTACHMENT_NOTE = '[Attachment could not be loaded]'

@Injectable()
export class IncomingService {
  private readonly log = new Logger('IncomingService')
  private readonly mutex = new KeyedMutex()

  constructor(
    private readonly store: DataStore,
    private readonly customers: CustomersService,
    private readonly conversations: ConversationsService,
    private readonly ai: AiReplyService,
    private readonly whatsapp: WhatsappGateway,
    private readonly media: MediaService,
  ) {}

  /** The company that owns the WhatsApp number. */
  private async companyId(): Promise<Id | null> {
    const companies = await this.store.table('companies').list()
    if (env.WHATSAPP_COMPANY) {
      const wanted = env.WHATSAPP_COMPANY.toLowerCase()
      return (
        companies.find((c) => c.id === env.WHATSAPP_COMPANY || c.name.toLowerCase() === wanted)?.id ??
        null
      )
    }
    return companies.length === 1 ? companies[0].id : null
  }

  async handleWahaEvent(body: unknown): Promise<void> {
    const parsed = eventSchema.safeParse(body)
    if (!parsed.success) return
    const evt = parsed.data
    if (evt.event !== 'message.any' && evt.event !== 'message') return
    if (evt.session !== env.WAHA_SESSION || !evt.payload) return
    const p = evt.payload

    const fromMe = p.fromMe === true
    // Messages we sent ourselves through the API are already stored.
    if (fromMe && p.source === 'api') return
    if (p.isGroupStatus) return

    const jid = p._data?.key?.remoteJid ?? (fromMe ? p.to : p.from)
    if (!jid || IGNORED_JID.test(jid) || jid === 'status@broadcast') return

    const text = (p.body ?? '').trim() || (p.hasMedia ? ATTACHMENT_NOTE : '')
    if (!text) return // reactions, system notices, empty events

    await this.mutex.run(jid, () => this.process({ jid, fromMe, text, p }))
  }

  private async process(args: {
    jid: string
    fromMe: boolean
    text: string
    p: z.infer<typeof payloadSchema>
  }): Promise<void> {
    const { jid, fromMe, p } = args

    const dup = await this.store.table('messages').findOne({ externalId: p.id })
    if (dup) return

    const companyId = await this.companyId()
    if (!companyId) {
      this.log.error(
        'Cannot tell which company owns the WhatsApp number. Set WHATSAPP_COMPANY in .env (company id or name).',
      )
      return
    }

    // Photos, voice messages and files: keep a copy and show a label as the text.
    const messageId = newId('m')
    let media: MediaRef | null = null
    let text = args.text
    if (p.hasMedia && p.media?.url) {
      media = await this.media.fetchFromWaha(
        p.media.url,
        companyId,
        messageId,
        p.media.mimetype ?? 'application/octet-stream',
        p.media.filename ?? null,
      )
      if (media) text = (p.body ?? '').trim() || MEDIA_LABEL[media.kind]
    }

    const at = p.timestamp ? p.timestamp * 1000 : Date.now()
    const pushName = fromMe ? undefined : p._data?.pushName?.trim() || undefined

    let conv = await this.store.table('conversations').findOne({ companyId, externalChatId: jid })
    let customer: CustomerRow | undefined
    if (conv) {
      customer = await this.store.table('customers').get(conv.customerId)
    } else {
      const phone = await this.phoneFor(jid, p._data?.key?.remoteJidAlt)
      const up = await this.customers.upsertByPhone(companyId, phone, pushName ?? null)
      customer = up.customer
      conv = await this.store.table('conversations').findOne({
        companyId,
        customerId: customer.id,
        channel: 'whatsapp',
      })
      if (conv) {
        conv = await this.conversations.patch(conv.id, { externalChatId: jid })
      } else {
        conv = await this.conversations.insertConversation(companyId, customer, {
          externalChatId: jid,
          controlMode: fromMe ? 'manager' : 'ai',
          status: fromMe ? 'manager_handling' : 'ai_working',
        })
      }
    }
    if (!customer) return
    if (pushName && !customer.name) {
      await this.store.table('customers').update(customer.id, { name: pushName })
    }

    if (fromMe) await this.onManagerMessage(conv, text, p.id, at, messageId, media)
    else await this.onCustomerMessage(conv, text, p.id, at, messageId, media)
  }

  private async onCustomerMessage(
    conv: ConversationRow,
    text: string,
    externalId: string,
    at: number,
    id: Id,
    media: MediaRef | null,
  ) {
    await this.conversations.addMessage(conv, 'customer', text, { externalId, at, id, media })
    // A new message reopens a closed chat.
    const status = conv.status === 'closed' ? (conv.controlMode === 'ai' ? 'ai_working' : 'manager_handling') : conv.status
    const fresh = await this.conversations.patch(conv.id, { unread: true, status })

    if (aiShouldAnswer(fresh)) {
      if (fresh.status === 'waiting_customer') {
        await this.conversations.patch(conv.id, { status: 'ai_working' })
      }
      this.ai.schedule(conv.id)
    }
  }

  /** A person wrote to the customer from the phone: the AI steps aside. */
  private async onManagerMessage(
    conv: ConversationRow,
    text: string,
    externalId: string,
    at: number,
    id: Id,
    media: MediaRef | null,
  ) {
    await this.conversations.addMessage(conv, 'manager', text, { externalId, at, id, media })
    if (conv.controlMode === 'ai') {
      this.ai.cancel(conv.id)
      await this.conversations.patch(conv.id, { controlMode: 'manager', status: 'manager_handling' })
      await this.conversations.addMessage(
        conv,
        'system',
        'A manager replied from the phone. The AI is paused.',
      )
    }
  }

  /** WhatsApp now identifies people by @lid. The real number comes with the event or from WAHA. */
  private async phoneFor(jid: string, alt: string | undefined): Promise<string> {
    if (PHONE_JID.test(jid)) return jid.replace(/@.*$/, '')
    if (alt && PHONE_JID.test(alt)) return alt.replace(/@.*$/, '')
    if (jid.endsWith('@lid')) {
      const pn = await this.whatsapp.lidToPhone(jid)
      if (pn) return pn
    }
    // Number unknown: keep the WhatsApp id so the chat still works.
    return jid.replace(/@.*$/, '')
  }
}
