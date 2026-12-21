import { Controller, Get, Module } from '@nestjs/common'
import { AiModule } from '../ai/ai.module.js'
import { DeepseekClient } from '../ai/deepseek.client.js'
import { AllowAdmin, CurrentUser, Public } from '../auth/auth.types.js'
import type { SessionUser } from '../common/types.js'
import { env } from '../config/env.js'
import { WhatsappGatewayModule } from '../whatsapp/whatsapp-gateway.module.js'
import { WhatsappSessions } from '../whatsapp/whatsapp-sessions.service.js'
import { WhatsappGateway } from '../whatsapp/whatsapp.gateway.js'

@Controller()
class SystemController {
  constructor(
    private readonly deepseek: DeepseekClient,
    private readonly whatsapp: WhatsappGateway,
    private readonly sessions: WhatsappSessions,
  ) {}

  @Public()
  @Get('health')
  health() {
    return { ok: true }
  }

  /** Lets the UI warn when WhatsApp is disconnected or the AI is not configured. */
  @AllowAdmin()
  @Get('system/status')
  async status(@CurrentUser() user: SessionUser) {
    const session = await this.sessions.sessionOf(user.companyId)
    let whatsapp: { configured: boolean; status: string | null; error?: string }
    if (!session) {
      whatsapp = { configured: false, status: 'NOT_CONNECTED' }
    } else {
      try {
        const info = await this.whatsapp.getSession(session)
        whatsapp = { configured: true, status: info?.status ?? 'NOT_CONNECTED' }
      } catch (err) {
        whatsapp = { configured: true, status: null, error: (err as Error).message }
      }
    }
    return {
      ai: { enabled: this.deepseek.enabled, model: env.DEEPSEEK_MODEL },
      whatsapp,
      webhookSecretConfigured: env.WAHA_WEBHOOK_HMAC_KEY.length > 0,
    }
  }
}

@Module({ imports: [AiModule, WhatsappGatewayModule], controllers: [SystemController] })
export class SystemModule {}
