import { Module } from '@nestjs/common'
import { WahaGateway } from './waha.gateway.js'
import { WhatsappGateway } from './whatsapp.gateway.js'

/** Swap useClass here to connect another WhatsApp provider. */
@Module({
  providers: [{ provide: WhatsappGateway, useClass: WahaGateway }],
  exports: [WhatsappGateway],
})
export class WhatsappGatewayModule {}
