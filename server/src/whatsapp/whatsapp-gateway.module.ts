import { Module } from '@nestjs/common'
import { WahaGateway } from './waha.gateway.js'
import { WhatsappConnectionController } from './whatsapp-connection.controller.js'
import { WhatsappSessions } from './whatsapp-sessions.service.js'
import { WhatsappGateway } from './whatsapp.gateway.js'

/** Swap useClass here to connect another WhatsApp provider. */
@Module({
  controllers: [WhatsappConnectionController],
  providers: [{ provide: WhatsappGateway, useClass: WahaGateway }, WhatsappSessions],
  exports: [WhatsappGateway, WhatsappSessions],
})
export class WhatsappGatewayModule {}
