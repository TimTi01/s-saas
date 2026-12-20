import { Module } from '@nestjs/common'
import { AiModule } from '../ai/ai.module.js'
import { ConversationsModule } from '../conversations/conversations.module.js'
import { CustomersModule } from '../customers/customers.module.js'
import { MediaModule } from '../media/media.module.js'
import { IncomingService } from './incoming.service.js'
import { WebhookController } from './webhook.controller.js'
import { WhatsappGatewayModule } from './whatsapp-gateway.module.js'

@Module({
  imports: [AiModule, ConversationsModule, CustomersModule, MediaModule, WhatsappGatewayModule],
  controllers: [WebhookController],
  providers: [IncomingService],
})
export class WebhookModule {}
