import { Module } from '@nestjs/common'
import { ConversationsModule } from '../conversations/conversations.module.js'
import { LeadsModule } from '../leads/leads.module.js'
import { WhatsappGatewayModule } from '../whatsapp/whatsapp-gateway.module.js'
import { FollowUpService } from '../followup/followup.service.js'
import { AiReplyService } from './ai-reply.service.js'
import { DeepseekClient } from './deepseek.client.js'

@Module({
  imports: [ConversationsModule, LeadsModule, WhatsappGatewayModule],
  providers: [DeepseekClient, AiReplyService, FollowUpService],
  exports: [DeepseekClient, AiReplyService],
})
export class AiModule {}
