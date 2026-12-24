import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common'
import { z } from 'zod'
import { CurrentUser } from '../auth/auth.types.js'
import type { SessionUser } from '../common/types.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { ConversationsService } from '../conversations/conversations.service.js'
import { AiReplyService } from './ai-reply.service.js'
import { SummaryService } from './summary.service.js'

const summarySchema = z.object({ lang: z.enum(['en', 'ru']).default('en') })

@Controller('conversations')
export class AiController {
  constructor(
    private readonly ai: AiReplyService,
    private readonly summaries: SummaryService,
    private readonly conversations: ConversationsService,
  ) {}

  /** Asks the AI to write the first message of a new chat. Answers at once, the message follows. */
  @Post(':id/ai-start')
  @HttpCode(202)
  async start(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.conversations.getOwn(user.companyId, id)
    void this.ai.openConversation(id)
    return { ok: true }
  }

  /** The overview of the chat for the manager (made now if the chat has changed). */
  @Post(':id/summary')
  @HttpCode(200)
  async summary(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body(new ZodPipe(summarySchema)) body: z.infer<typeof summarySchema>,
  ) {
    return { summary: await this.summaries.forManager(user.companyId, id, body.lang) }
  }
}
