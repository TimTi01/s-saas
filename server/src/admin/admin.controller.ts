import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common'
import { z } from 'zod'
import { AdminOnly, CurrentUser } from '../auth/auth.types.js'
import type { SessionUser } from '../common/types.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { AdminService } from './admin.service.js'

const infoSchema = z.object({
  companyName: z.string().trim().min(1, 'The company name is required.').max(200),
  knowledge: z.string().max(60_000, 'The text is too long (60 000 characters at most).'),
})

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the format HH:MM.')
const followUpSchema = z
  .object({
    enabled: z.boolean(),
    stepsHours: z.array(z.number().int().min(1).max(720)).min(1, 'Add at least one step.').max(3),
    windowStart: time,
    windowEnd: time,
  })
  .refine((v) => v.windowStart < v.windowEnd, { message: 'The window must start before it ends.' })

const inviteSchema = z.object({
  label: z.string().trim().max(120).default(''),
  days: z.number().int().min(1).max(60).default(7),
})

/** Everything here is for service administrators only (403 for everybody else). */
@AdminOnly()
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('companies')
  companies() {
    return this.admin.companies()
  }

  @Get('companies/:id')
  company(@Param('id') id: string) {
    return this.admin.company(id)
  }

  @Put('companies/:id/info')
  async updateInfo(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body(new ZodPipe(infoSchema)) body: z.infer<typeof infoSchema>,
  ) {
    await this.admin.updateCompanyInfo(user, id, body)
    return { ok: true }
  }

  @Get('companies/:id/conversations')
  conversations(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.admin.conversations(user, id)
  }

  @Get('companies/:id/conversations/:conversationId')
  conversation(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Param('conversationId') conversationId: string,
  ) {
    return this.admin.conversation(user, id, conversationId)
  }

  @Get('follow-up')
  followUp() {
    return this.admin.followUp()
  }

  @Put('follow-up')
  async setFollowUp(
    @CurrentUser() user: SessionUser,
    @Body(new ZodPipe(followUpSchema)) body: z.infer<typeof followUpSchema>,
  ) {
    await this.admin.setFollowUp(user, body)
    return { ok: true }
  }

  @Get('invites')
  invites() {
    return this.admin.invites()
  }

  @Post('invites')
  @HttpCode(200)
  createInvite(
    @CurrentUser() user: SessionUser,
    @Body(new ZodPipe(inviteSchema)) body: z.infer<typeof inviteSchema>,
  ) {
    return this.admin.createInvite(user, body.label, body.days)
  }

  @Post('invites/:id/revoke')
  @HttpCode(200)
  async revoke(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.admin.revokeInvite(user, id)
    return { ok: true }
  }

  @Get('audit')
  audit() {
    return this.admin.auditLog()
  }
}
