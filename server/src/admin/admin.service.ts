import { BadRequestException, Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common'
import { createHash, randomBytes } from 'node:crypto'
import {
  DEFAULT_FOLLOW_UP,
  type AuditRow,
  type FollowUpConfig,
  type Id,
  type InviteRow,
  type SessionUser,
} from '../common/types.js'
import { getTimezone, isTimezone, setTimezone, TIMEZONES } from '../config/timezone.js'
import { DEFAULT_BEHAVIOR, DEFAULT_STYLE } from '../ai/prompt.js'
import { newId } from '../common/util.js'
import { DataStore } from '../store/data-store.js'
import { WhatsappGateway } from '../whatsapp/whatsapp.gateway.js'

const DAY_MS = 24 * 60 * 60 * 1000
const AUDIT_DEDUPE_MS = 10 * 60 * 1000
const AUDIT_KEEP = 1000

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** What the service administrators see: all companies, read-only access to their chats. */
@Injectable()
export class AdminService implements OnModuleInit {
  constructor(
    private readonly store: DataStore,
    private readonly whatsapp: WhatsappGateway,
  ) {}

  /** The time zone chosen by an administrator wins over the COMPANY_TIMEZONE default. */
  async onModuleInit(): Promise<void> {
    const saved = (await this.store.table('config').get('global'))?.timezone
    if (saved) setTimezone(saved)
  }

  // ---- time zone

  timezone() {
    return { current: getTimezone(), options: TIMEZONES }
  }

  async setTimezone(admin: SessionUser, id: string): Promise<void> {
    if (!isTimezone(id)) throw new BadRequestException('Choose one of the listed time zones.')
    const table = this.store.table('config')
    if (await table.get('global')) await table.update('global', { timezone: id })
    else await table.insert({ id: 'global', followUp: DEFAULT_FOLLOW_UP, timezone: id })
    setTimezone(id)
    await this.audit(admin, 'edit_config', null, null)
  }

  // ---- companies

  async companies() {
    const [companies, users, customers, conversations, messages, usage] = await Promise.all([
      this.store.table('companies').list(),
      this.store.table('users').list(),
      this.store.table('customers').list(),
      this.store.table('conversations').list(),
      this.store.table('messages').list(),
      this.store.table('usage').list(),
    ])
    const since = Date.now() - 30 * DAY_MS
    return companies
      .filter((c) => !c.service)
      .map((c) => {
        const own = <T extends { companyId: Id }>(rows: T[]) => rows.filter((r) => r.companyId === c.id)
        const msgs = own(messages)
        const tokens30d = own(usage)
          .filter((u) => new Date(u.day).getTime() >= since)
          .reduce((sum, u) => sum + u.promptCacheHit + u.promptCacheMiss + u.completion, 0)
        return {
          id: c.id,
          name: c.name,
          users: own(users).length,
          customers: own(customers).length,
          conversations: own(conversations).length,
          needsManager: own(conversations).filter((x) => x.status === 'needs_manager').length,
          messages: msgs.length,
          aiMessages: msgs.filter((m) => m.sender === 'ai').length,
          lastMessageAt: msgs.reduce((max, m) => Math.max(max, m.createdAt), 0) || null,
          whatsappConnected: !!c.whatsappSession,
          tokens30d,
        }
      })
      .sort((a, b) => (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0))
  }

  async company(companyId: Id) {
    const company = await this.store.table('companies').get(companyId)
    if (!company || company.service) throw new NotFoundException('Company not found.')
    const [users, settings, usage, leads] = await Promise.all([
      this.store.table('users').list({ companyId }),
      this.store.table('settings').get(companyId),
      this.store.table('usage').list({ companyId }),
      this.store.table('leads').list({ companyId }),
    ])
    let whatsapp: { status: string | null; phone: string | null; error?: string } = {
      status: 'NOT_CONNECTED',
      phone: null,
    }
    if (company.whatsappSession) {
      try {
        const info = await this.whatsapp.getSession(company.whatsappSession)
        whatsapp = { status: info?.status ?? 'NOT_CONNECTED', phone: info?.phone ?? null }
      } catch (err) {
        whatsapp = { status: null, phone: null, error: (err as Error).message }
      }
    }
    return {
      id: company.id,
      name: company.name,
      settings: {
        companyName: settings?.companyName ?? company.name,
        knowledge: settings?.knowledge ?? '',
        communicationStyle: settings?.communicationStyle ?? '',
        behavior: settings?.behavior ?? '',
      },
      defaults: { communicationStyle: DEFAULT_STYLE, behavior: DEFAULT_BEHAVIOR },
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        username: u.username,
        role: u.role ?? 'member',
      })),
      leads: leads.filter((l) => !l.lost).length,
      whatsapp,
      usage: usage.sort((a, b) => a.day.localeCompare(b.day)).slice(-30),
    }
  }

  async updateCompanyInfo(
    admin: SessionUser,
    companyId: Id,
    input: { companyName: string; knowledge: string; communicationStyle: string; behavior: string },
  ): Promise<void> {
    const company = await this.store.table('companies').get(companyId)
    if (!company) throw new NotFoundException('Company not found.')
    const table = this.store.table('settings')
    if (await table.get(companyId)) await table.update(companyId, input)
    else await table.insert({ id: companyId, companyId, ...input })
    await this.audit(admin, 'edit_company_info', company.id, null)
  }

  // ---- reading chats (read-only, always logged)

  async conversations(admin: SessionUser, companyId: Id) {
    const company = await this.store.table('companies').get(companyId)
    if (!company) throw new NotFoundException('Company not found.')
    const [conversations, customers, messages] = await Promise.all([
      this.store.table('conversations').list({ companyId }),
      this.store.table('customers').list({ companyId }),
      this.store.table('messages').list({ companyId }),
    ])
    await this.audit(admin, 'view_chats', company.id, null)
    return conversations
      .map((c) => {
        const own = messages
          .filter((m) => m.conversationId === c.id && m.sender !== 'system')
          .sort((a, b) => a.createdAt - b.createdAt)
        const customer = customers.find((x) => x.id === c.customerId)
        return {
          id: c.id,
          customerName: customer?.name ?? null,
          customerPhone: customer?.phone ?? '',
          status: c.status,
          controlMode: c.controlMode,
          lastMessageAt: c.lastMessageAt,
          messages: own.length,
          lastMessage: own.length ? own[own.length - 1].body.slice(0, 120) : null,
        }
      })
      .sort((a, b) => b.lastMessageAt - a.lastMessageAt)
  }

  async conversation(admin: SessionUser, companyId: Id, conversationId: Id) {
    const conv = await this.store.table('conversations').get(conversationId)
    if (!conv || conv.companyId !== companyId) throw new NotFoundException('Conversation not found.')
    const company = await this.store.table('companies').get(companyId)
    const [customer, messages] = await Promise.all([
      this.store.table('customers').get(conv.customerId),
      this.store.table('messages').list({ conversationId }),
    ])
    await this.audit(admin, 'view_conversation', companyId, conversationId, company?.name ?? null)
    return {
      id: conv.id,
      status: conv.status,
      controlMode: conv.controlMode,
      initialContext: conv.initialContext,
      customer: { name: customer?.name ?? null, phone: customer?.phone ?? '' },
      messages: messages.sort((a, b) => a.createdAt - b.createdAt),
    }
  }

  /** What the client's Analytics page is computed from: no message texts, no names. */
  async analytics(admin: SessionUser, companyId: Id) {
    const company = await this.store.table('companies').get(companyId)
    if (!company || company.service) throw new NotFoundException('Company not found.')
    const [conversations, leads, leadEvents] = await Promise.all([
      this.store.table('conversations').list({ companyId }),
      this.store.table('leads').list({ companyId }),
      this.store.table('leadEvents').list({ companyId }),
    ])
    await this.audit(admin, 'view_analytics', company.id, null, company.name)
    return { conversations, leads, leadEvents }
  }

  // ---- service-wide settings

  async followUp(): Promise<FollowUpConfig> {
    return (await this.store.table('config').get('global'))?.followUp ?? DEFAULT_FOLLOW_UP
  }

  async setFollowUp(admin: SessionUser, followUp: FollowUpConfig): Promise<void> {
    const table = this.store.table('config')
    if (await table.get('global')) await table.update('global', { followUp })
    else await table.insert({ id: 'global', followUp })
    await this.audit(admin, 'edit_config', null, null)
  }

  // ---- invitations

  async invites() {
    const [invites, companies] = await Promise.all([
      this.store.table('invites').list(),
      this.store.table('companies').list(),
    ])
    const now = Date.now()
    return invites
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((i) => ({
        id: i.id,
        label: i.label,
        createdAt: i.createdAt,
        expiresAt: i.expiresAt,
        usedAt: i.usedAt,
        usedBy: companies.find((c) => c.id === i.usedByCompanyId)?.name ?? null,
        status: i.usedAt ? 'used' : i.expiresAt < now ? 'expired' : 'active',
      }))
  }

  /** The secret is returned once. Only its hash is stored, so a lost link cannot be shown again. */
  async createInvite(admin: SessionUser, label: string, days: number) {
    const token = randomBytes(24).toString('base64url')
    const row: InviteRow = {
      id: newId('inv'),
      tokenHash: hashToken(token),
      label,
      createdAt: Date.now(),
      expiresAt: Date.now() + days * DAY_MS,
      createdBy: admin.name,
      usedAt: null,
      usedByCompanyId: null,
    }
    await this.store.table('invites').insert(row)
    await this.audit(admin, 'create_invite', null, row.id)
    return { id: row.id, token, expiresAt: row.expiresAt }
  }

  async revokeInvite(admin: SessionUser, id: Id): Promise<void> {
    const invite = await this.store.table('invites').get(id)
    if (!invite) throw new NotFoundException('Invitation not found.')
    if (invite.usedAt) throw new BadRequestException('This invitation was already used.')
    await this.store.table('invites').delete(id)
    await this.audit(admin, 'revoke_invite', null, id)
  }

  // ---- audit log

  async audit(
    admin: SessionUser,
    action: AuditRow['action'],
    companyId: Id | null,
    targetId: Id | null,
    companyName?: string | null,
  ): Promise<void> {
    const table = this.store.table('audit')
    const now = Date.now()
    // Opening the same thing again within a few minutes is one entry, not a flood.
    const recent = (await table.list({ adminId: admin.id, action, targetId, companyId })).find(
      (a) => now - a.at < AUDIT_DEDUPE_MS,
    )
    if (recent) return
    const name =
      companyName ?? (companyId ? ((await this.store.table('companies').get(companyId))?.name ?? null) : null)
    await table.insert({
      id: newId('au'),
      at: now,
      adminId: admin.id,
      adminName: admin.name,
      action,
      companyId,
      companyName: name,
      targetId,
    })
    const all = await table.list()
    if (all.length > AUDIT_KEEP) {
      for (const old of all.sort((a, b) => a.at - b.at).slice(0, all.length - AUDIT_KEEP)) {
        await table.delete(old.id)
      }
    }
  }

  async auditLog() {
    return (await this.store.table('audit').list()).sort((a, b) => b.at - a.at).slice(0, 200)
  }
}
