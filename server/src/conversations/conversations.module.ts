import { Module } from '@nestjs/common'
import { CustomersModule } from '../customers/customers.module.js'
import { MediaModule } from '../media/media.module.js'
import { WhatsappGatewayModule } from '../whatsapp/whatsapp-gateway.module.js'
import { ConversationsController } from './conversations.controller.js'
import { ConversationsService } from './conversations.service.js'

@Module({
  imports: [CustomersModule, MediaModule, WhatsappGatewayModule],
  controllers: [ConversationsController],
  providers: [ConversationsService],
  exports: [ConversationsService],
})
export class ConversationsModule {}
