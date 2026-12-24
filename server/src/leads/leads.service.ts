import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import type { Actor, Id, LeadEventRow, LeadRow, SessionUser, StageId } from '../common/types.js'
import { STAGE_ORDER } from '../common/types.js'
import { newId, validatePhone } from '../common/util.js'
import { ConversationsService } from '../conversations/conversations.service.js'
import { CustomersService } from '../customers/customers.service.js'
import { DataStore } from '../store/data-store.js'

export interface CreateLeadInput {
  name: string
  phone: string
  description: string
  value?: number | null
  /** What was discussed before (e.g. a phone call). Becomes the AI's background note. */
  notes?: string
  /** True: the AI leads the new chat. False: the chat starts in the manager's hands. */
  aiStarts?: boolean
}

@Injectable()
export class LeadsService {
  constructor(
    private readonly store: DataStore,
    private readonly customers: CustomersService,
    private readonly conversations: ConversationsService,
  ) {}

  private async getOwn(companyId: Id, id: Id): Promise<LeadRow> {
    const lead = await this.store.table('leads').get(id)
    if (!lead || lead.companyId !== companyId) throw new NotFoundException('Lead not found.')
    return lead
  }

  private event(
    lead: LeadRow,
    kind: LeadEventRow['kind'],
    fromStage: StageId | null,
    toStage: StageId | null,
    by: Actor,
  ): Promise<LeadEventRow> {
    return this.store.table('leadEvents').insert({
      id: newId('le'),
      companyId: lead.companyId,
      leadId: lead.id,
      kind,
      fromStage,
      toStage,
      at: Date.now(),
      by,
    })
  }

  /** Creates a lead together with its customer and chat, reusing them if the phone is known. */
  async create(
    user: SessionUser,
    input: CreateLeadInput,
  ): Promise<{ leadId: Id; conversationId: Id }> {
    const phoneError = validatePhone(input.phone)
    if (phoneError) throw new BadRequestException(phoneError)

    const { customer } = await this.customers.upsertByPhone(
      user.companyId,
      input.phone,
      input.name.trim(),
    )
    const notes = input.notes?.trim() || null
    const convs = this.store.table('conversations')
    let conv = await convs.findOne({
      companyId: user.companyId,
      customerId: customer.id,
      channel: 'whatsapp',
    })
    if (conv) {
      if (notes) {
        conv = await convs.update(conv.id, {
          initialContext: conv.initialContext ? `${conv.initialContext}\n\n${notes}` : notes,
        })
      }
    } else {
      conv = await this.conversations.insertConversation(user.companyId, customer, {
        initialContext: notes,
        controlMode: input.aiStarts ? 'ai' : 'manager',
        status: input.aiStarts ? 'ai_working' : 'manager_handling',
      })
    }

    const lead = await this.store.table('leads').insert({
      id: newId('ld'),
      companyId: user.companyId,
      customerId: customer.id,
      conversationId: conv.id,
      stage: 'new_lead',
      description: input.description.trim(),
      value: input.value ?? null,
      lost: false,
      createdAt: Date.now(),
    })
    await this.event(lead, 'created', null, 'new_lead', { type: 'user', name: user.name })
    return { leadId: lead.id, conversationId: conv.id }
  }

  async move(companyId: Id, id: Id, stage: StageId, by: Actor): Promise<void> {
    const lead = await this.getOwn(companyId, id)
    if (lead.lost) throw new BadRequestException('Return the lead to the pipeline first.')
    if (lead.stage === stage) return
    await this.store.table('leads').update(id, { stage })
    await this.event(lead, 'stage_changed', lead.stage, stage, by)
  }

  async markLost(user: SessionUser, id: Id): Promise<void> {
    const lead = await this.getOwn(user.companyId, id)
    if (lead.lost) return
    await this.store.table('leads').update(id, { lost: true })
    await this.event(lead, 'marked_lost', lead.stage, null, { type: 'user', name: user.name })
  }

  async reopen(user: SessionUser, id: Id): Promise<void> {
    const lead = await this.getOwn(user.companyId, id)
    if (!lead.lost) return
    await this.store.table('leads').update(id, { lost: false })
    await this.event(lead, 'reopened', null, lead.stage, { type: 'user', name: user.name })
  }

  /**
   * The AI may only move a lead forward, and only up to "Calculation".
   * Later stages are the manager's decision.
   */
  async advanceByAi(companyId: Id, customerId: Id, target: 'calculation'): Promise<void> {
    const leads = await this.store.table('leads').list({ companyId, customerId })
    for (const lead of leads) {
      if (lead.lost) continue
      if (STAGE_ORDER.indexOf(lead.stage) >= STAGE_ORDER.indexOf(target)) continue
      await this.store.table('leads').update(lead.id, { stage: target })
      await this.event(lead, 'stage_changed', lead.stage, target, {
        type: 'ai',
        name: 'AI assistant',
      })
    }
  }

  /**
   * The AI moves the lead of this chat to where the conversation really is. It may go forward or
   * back, never to "sale" (that is confirmed by a manager), and never back over a stage a manager
   * set by hand. "declined" marks the lead as lost; a manager can return it.
   */
  async aiSetStage(companyId: Id, customerId: Id, target: StageId | 'declined'): Promise<void> {
    const leads = (await this.store.table('leads').list({ companyId, customerId })).filter((l) => !l.lost)
    const lead = leads.sort((a, b) => b.createdAt - a.createdAt)[0]
    if (!lead) return
    const by: Actor = { type: 'ai', name: 'AI assistant' }
    if (target === 'declined') {
      await this.store.table('leads').update(lead.id, { lost: true })
      await this.event(lead, 'marked_lost', lead.stage, null, by)
      return
    }
    if (lead.stage === target) return
    const events = (await this.store.table('leadEvents').list({ leadId: lead.id })).filter((e) => e.kind === 'stage_changed')
    const lastMove = events.sort((a, b) => b.at - a.at)[0]
    const backwards = STAGE_ORDER.indexOf(target) < STAGE_ORDER.indexOf(lead.stage)
    if (backwards && lastMove?.by.type === 'user') return
    await this.store.table('leads').update(lead.id, { stage: target })
    await this.event(lead, 'stage_changed', lead.stage, target, by)
  }
}
