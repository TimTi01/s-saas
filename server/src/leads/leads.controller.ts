import { Body, Controller, HttpCode, Param, Post, Put } from '@nestjs/common'
import { z } from 'zod'
import { CurrentUser } from '../auth/auth.types.js'
import { type SessionUser, STAGE_ORDER } from '../common/types.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { LeadsService } from './leads.service.js'

const createSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required.').max(120),
  phone: z.string().min(1, 'Phone number is required.').max(40),
  description: z.string().trim().max(300).default(''),
  value: z.number().min(0).max(1e9).nullable().optional(),
  /** The AI leads the chat (and may write first). Off: a manager talks to the customer. */
  aiStarts: z.boolean().default(false),
  notes: z.string().max(5000).optional(),
})
const stageSchema = z.object({ stage: z.enum(STAGE_ORDER as [string, ...string[]]) })

@Controller('leads')
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Post()
  create(
    @CurrentUser() user: SessionUser,
    @Body(new ZodPipe(createSchema)) body: z.infer<typeof createSchema>,
  ) {
    return this.leads.create(user, body)
  }

  @Put(':id/stage')
  async stage(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body(new ZodPipe(stageSchema)) body: z.infer<typeof stageSchema>,
  ) {
    await this.leads.move(user.companyId, id, body.stage as never, { type: 'user', name: user.name })
    return { ok: true }
  }

  @Post(':id/lost')
  @HttpCode(200)
  async lost(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.leads.markLost(user, id)
    return { ok: true }
  }

  @Post(':id/reopen')
  @HttpCode(200)
  async reopen(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.leads.reopen(user, id)
    return { ok: true }
  }
}
