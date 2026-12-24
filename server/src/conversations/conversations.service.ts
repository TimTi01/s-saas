import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import type {
  Channel,
  ControlMode,
  ConversationRow,
  ConversationStatus,
  CustomerRow,
  Id,
  MediaRef,
  MessageRow,
  MessageSender,
  SessionUser,
} from '../common/types.js'
import { newId, validatePhone } from '../common/util.js'
import { CustomersService } from '../customers/customers.service.js'
import { DataStore } from '../store/data-store.js'
import { MEDIA_LABEL, MAX_MEDIA_BYTES, MediaService, mediaKindOf } from '../media/media.service.js'
import { WhatsappSessions } from '../whatsapp/whatsapp-sessions.service.js'
import { WhatsappError, WhatsappGateway } from '../whatsapp/whatsapp.gateway.js'

/** Programs and scripts: refused so the app cannot be used to spread malware. */
const BLOCKED_EXTENSIONS = /\.(exe|msi|bat|cmd|com|scr|js|jse|vbs|vbe|ps1|jar|apk|dll|lnk|sh)$/i

@Injectable()
export class ConversationsService {
  private readonly log = new Logger('ConversationsService')

  constructor(
    private readonly store: DataStore,
    private readonly customers: CustomersService,
    private readonly whatsapp: WhatsappGateway,
    private readonly media: MediaService,
    private readonly sessions: WhatsappSessions,
  ) {}

  /** Loads a conversation of the given company. Other companies' ids look like "not found". */
  async getOwn(companyId: Id, id: Id): Promise<ConversationRow> {
    const conv = await this.store.table('conversations').get(id)
    if (!conv || conv.companyId !== companyId) throw new NotFoundException('Conversation not found.')
    return conv
  }

  async create(
    user: SessionUser,
    input: { phone: string; channel: Channel; name?: string; context?: string },
  ): Promise<{ conversationId: Id; customerReused: boolean }> {
    const phoneError = validatePhone(input.phone)
    if (phoneError) throw new BadRequestException(phoneError)

    const { customer, reused } = await this.customers.upsertByPhone(
      user.companyId,
      input.phone,
      input.name?.trim() || null,
    )
    const existing = await this.store.table('conversations').findOne({
      companyId: user.companyId,
      customerId: customer.id,
      channel: input.channel,
    })
    // One customer, one chat per channel.
    if (existing) {
      throw new ConflictException({
        message: 'A conversation with this phone number already exists.',
        existingConversationId: existing.id,
      })
    }
    const conv = await this.insertConversation(user.companyId, customer, {
      initialContext: input.context?.trim() || null,
    })
    return { conversationId: conv.id, customerReused: reused }
  }

  async insertConversation(
    companyId: Id,
    customer: CustomerRow,
    opts: {
      initialContext?: string | null
      externalChatId?: string | null
      controlMode?: ControlMode
      status?: ConversationStatus
    } = {},
  ): Promise<ConversationRow> {
    const now = Date.now()
    return this.store.table('conversations').insert({
      id: newId('co'),
      companyId,
      customerId: customer.id,
      channel: 'whatsapp',
      status: opts.status ?? 'ai_working',
      controlMode: opts.controlMode ?? 'ai',
      initialContext: opts.initialContext ?? null,
      unread: false,
      createdAt: now,
      lastMessageAt: now,
      externalChatId: opts.externalChatId ?? null,
    })
  }

  async addMessage(
    conv: ConversationRow,
    sender: MessageSender,
    body: string,
    opts: { externalId?: string | null; at?: number; id?: Id; media?: MediaRef | null; followUp?: boolean } = {},
  ): Promise<MessageRow> {
    const at = opts.at ?? Date.now()
    const msg = await this.store.table('messages').insert({
      id: opts.id ?? newId('m'),
      companyId: conv.companyId,
      conversationId: conv.id,
      sender,
      body,
      createdAt: at,
      externalId: opts.externalId ?? null,
      ...(opts.media ? { media: opts.media } : {}),
      ...(opts.followUp ? { followUp: true } : {}),
    })
    const fresh = await this.store.table('conversations').get(conv.id)
    if (fresh && at > fresh.lastMessageAt) {
      await this.store.table('conversations').update(conv.id, { lastMessageAt: at })
    }
    // A person stepped in: the AI's hourly count starts again and an earlier pause is lifted.
    if (sender === 'manager') {
      await this.store.table('conversations').update(conv.id, { aiQuotaResetAt: at, aiPausedUntil: null })
    }
    return msg
  }

  async patch(id: Id, patch: Partial<Omit<ConversationRow, 'id'>>): Promise<ConversationRow> {
    return this.store.table('conversations').update(id, patch)
  }

  async markRead(companyId: Id, id: Id): Promise<void> {
    const conv = await this.getOwn(companyId, id)
    if (conv.unread) await this.patch(id, { unread: false })
  }

  async setStatus(companyId: Id, id: Id, status: ConversationStatus): Promise<void> {
    await this.getOwn(companyId, id)
    await this.patch(id, { status })
  }

  /** Manager takes the chat from the AI, or hands it back. */
  async setControl(user: SessionUser, id: Id, mode: ControlMode): Promise<void> {
    const conv = await this.getOwn(user.companyId, id)
    await this.patch(id, {
      controlMode: mode,
      status: mode === 'manager' ? 'manager_handling' : 'ai_working',
      aiQuotaResetAt: Date.now(),
      aiPausedUntil: null,
    })
    await this.addMessage(
      conv,
      'system',
      mode === 'manager'
        ? `${user.name} took over the conversation. The AI is paused.`
        : 'The conversation was handed back to the AI.',
    )
  }

  /** Sends a message written by a manager through WhatsApp and stores it. */
  async sendManagerMessage(user: SessionUser, id: Id, text: string): Promise<void> {
    const conv = await this.getOwn(user.companyId, id)
    if (conv.controlMode !== 'manager') {
      throw new BadRequestException('Take over the conversation before writing to the customer.')
    }
    const body = text.trim()
    if (!body) throw new BadRequestException('Write a message first.')

    const session = await this.sessions.require(conv.companyId)
    const chatId = await this.chatIdFor(conv)
    let externalId: string | null = null
    try {
      externalId = (await this.whatsapp.sendText(session, chatId, body)).id
    } catch (err) {
      this.log.warn(`Manager message not sent: ${(err as Error).message}`)
      throw new BadRequestException(
        err instanceof WhatsappError
          ? 'The message could not be sent through WhatsApp. Check that the WhatsApp session is connected.'
          : 'The message could not be sent.',
      )
    }
    await this.addMessage(conv, 'manager', body, { externalId })
    if (conv.status === 'closed') await this.patch(id, { status: 'manager_handling' })
  }

  /** Sends a photo, video or file written by a manager and keeps a copy. */
  async sendManagerAttachment(
    user: SessionUser,
    id: Id,
    file: { data: Buffer; mimetype: string; filename: string; caption: string },
  ): Promise<void> {
    const conv = await this.getOwn(user.companyId, id)
    if (conv.controlMode !== 'manager') {
      throw new BadRequestException('Take over the conversation before writing to the customer.')
    }
    if (file.data.length === 0) throw new BadRequestException('The file is empty.')
    if (file.data.length > MAX_MEDIA_BYTES) throw new BadRequestException('The file is larger than 16 MB.')
    if (BLOCKED_EXTENSIONS.test(file.filename)) {
      throw new BadRequestException('This file type cannot be sent. Send it as a .zip if you must.')
    }

    const mimetype = file.mimetype.split(';')[0].trim().toLowerCase() || 'application/octet-stream'
    const kind = mediaKindOf(mimetype)
    const session = await this.sessions.require(conv.companyId)
    const chatId = await this.chatIdFor(conv)
    let externalId: string | null = null
    try {
      externalId = (
        await this.whatsapp.sendMedia(
          session,
          chatId,
          { kind, mimetype, filename: file.filename, data: file.data },
          file.caption,
        )
      ).id
    } catch (err) {
      this.log.warn(`Attachment not sent: ${(err as Error).message}`)
      throw new BadRequestException(
        'The file could not be sent through WhatsApp. Check the connection, or the file may be too large or unsupported.',
      )
    }
    const messageId = newId('m')
    await this.media.save(conv.companyId, messageId, file.data)
    await this.addMessage(conv, 'manager', file.caption || MEDIA_LABEL[kind], {
      externalId,
      id: messageId,
      media: { kind, mimetype, filename: file.filename, size: file.data.length },
    })
    if (conv.status === 'closed') await this.patch(id, { status: 'manager_handling' })
  }

  /** The WhatsApp chat id of a conversation, looked up from the phone number on first use. */
  async chatIdFor(conv: ConversationRow): Promise<string> {
    if (conv.externalChatId) return conv.externalChatId
    const customer = await this.store.table('customers').get(conv.customerId)
    if (!customer) throw new NotFoundException('Customer not found.')
    const session = await this.sessions.require(conv.companyId)
    let chatId: string | null
    try {
      chatId = await this.whatsapp.resolveChatId(session, customer.phone)
    } catch (err) {
      this.log.warn(`Could not look up ${customer.phoneKey}: ${(err as Error).message}`)
      throw new BadRequestException(
        'Could not reach WhatsApp. Check that the WhatsApp session is connected.',
      )
    }
    if (!chatId) throw new BadRequestException('This phone number is not registered on WhatsApp.')
    await this.patch(conv.id, { externalChatId: chatId })
    return chatId
  }
}
