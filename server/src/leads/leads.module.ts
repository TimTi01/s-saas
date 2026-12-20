import { Module } from '@nestjs/common'
import { ConversationsModule } from '../conversations/conversations.module.js'
import { CustomersModule } from '../customers/customers.module.js'
import { LeadsController } from './leads.controller.js'
import { LeadsService } from './leads.service.js'

@Module({
  imports: [CustomersModule, ConversationsModule],
  controllers: [LeadsController],
  providers: [LeadsService],
  exports: [LeadsService],
})
export class LeadsModule {}
