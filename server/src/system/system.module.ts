import { Controller, Get, Module } from '@nestjs/common'
import { AiModule } from '../ai/ai.module.js'
import { DeepseekClient } from '../ai/deepseek.client.js'
import { Public } from '../auth/auth.types.js'
import { env } from '../config/env.js'
import { WhatsappGatewayModule } from '../whatsapp/whatsapp-gateway.module.js'
import { WhatsappGateway } from '../whatsapp/whatsapp.gateway.js'

@Controller()
class SystemController {
  constructor(
    private readonly deepseek: DeepseekClient,
    private readonly whatsapp: WhatsappGateway,
  ) {}

  @Public()
  @Get('health')
  health() {
    return { ok: true }
  }

  /** Lets the UI warn when WhatsApp is disconnected or the AI is not configured. */
  @Get('system/status')
  async status() {
    return {
      ai: { enabled: this.deepseek.enabled, model: env.DEEPSEEK_MODEL },
      whatsapp: await this.whatsapp.sessionStatus(),
      webhookSecretConfigured: env.WAHA_WEBHOOK_HMAC_KEY.length > 0,
    }
  }
}

@Module({ imports: [AiModule, WhatsappGatewayModule], controllers: [SystemController] })
export class SystemModule {}
