import { BadRequestException, Body, Controller, Headers, HttpCode, Param, Post, Put, Req } from '@nestjs/common'
import type { Request } from 'express'
import { z } from 'zod'
import { CurrentUser } from '../auth/auth.types.js'
import { CONVERSATION_STATUSES, type SessionUser } from '../common/types.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { ConversationsService } from './conversations.service.js'

const createSchema = z.object({
  phone: z.string().min(1, 'Phone number is required.').max(40),
  channel: z.literal('whatsapp'),
  name: z.string().max(120).optional(),
  context: z.string().max(5000).optional(),
})
const messageSchema = z.object({ text: z.string().min(1, 'Write a message first.').max(4000) })
const statusSchema = z.object({ status: z.enum(CONVERSATION_STATUSES as [string, ...string[]]) })
const controlSchema = z.object({ mode: z.enum(['ai', 'manager']) })

@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Post()
  create(
    @CurrentUser() user: SessionUser,
    @Body(new ZodPipe(createSchema)) body: z.infer<typeof createSchema>,
  ) {
    return this.conversations.create(user, body)
  }

  @Post(':id/messages')
  @HttpCode(200)
  async send(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body(new ZodPipe(messageSchema)) body: z.infer<typeof messageSchema>,
  ) {
    await this.conversations.sendManagerMessage(user, id, body.text)
    return { ok: true }
  }

  /** Raw file bytes in the body; the name and the caption travel in headers (URL-encoded). */
  @Post(':id/attachments')
  @HttpCode(200)
  async attach(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Req() req: Request,
    @Headers('content-type') contentType: string | undefined,
    @Headers('x-filename') filename: string | undefined,
    @Headers('x-caption') caption: string | undefined,
  ) {
    if (!Buffer.isBuffer(req.body)) throw new BadRequestException('No file received.')
    const decode = (v: string | undefined) => {
      try {
        return decodeURIComponent(v ?? '')
      } catch {
        return ''
      }
    }
    const name = decode(filename).replace(/[\\/\0]/g, '_').slice(0, 150) || 'file'
    await this.conversations.sendManagerAttachment(user, id, {
      data: req.body,
      mimetype: contentType ?? 'application/octet-stream',
      filename: name,
      caption: decode(caption).slice(0, 1000),
    })
    return { ok: true }
  }

  @Post(':id/read')
  @HttpCode(200)
  async read(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.conversations.markRead(user.companyId, id)
    return { ok: true }
  }

  @Put(':id/status')
  async status(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body(new ZodPipe(statusSchema)) body: z.infer<typeof statusSchema>,
  ) {
    await this.conversations.setStatus(user.companyId, id, body.status as never)
    return { ok: true }
  }

  @Put(':id/control')
  async control(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body(new ZodPipe(controlSchema)) body: z.infer<typeof controlSchema>,
  ) {
    await this.conversations.setControl(user, id, body.mode)
    return { ok: true }
  }
}
