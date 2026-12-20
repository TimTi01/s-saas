import {
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  Logger,
  Post,
  type RawBodyRequest,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common'
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Request } from 'express'
import { Public } from '../auth/auth.types.js'
import { env } from '../config/env.js'
import { IncomingService } from './incoming.service.js'

@Controller('webhooks')
export class WebhookController {
  private readonly log = new Logger('WebhookController')

  constructor(private readonly incoming: IncomingService) {}

  @Public()
  @Post('waha')
  @HttpCode(200)
  waha(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-webhook-hmac') signature: string | undefined,
  ): { ok: true } {
    if (!env.WAHA_WEBHOOK_HMAC_KEY) {
      this.log.error('WAHA_WEBHOOK_HMAC_KEY is not set: webhooks are refused.')
      throw new ServiceUnavailableException('Webhook secret is not configured.')
    }
    if (!signature || !req.rawBody || !this.validSignature(req.rawBody, signature)) {
      this.log.warn('Webhook with a missing or wrong signature was refused.')
      throw new ForbiddenException('Invalid signature.')
    }
    // Answer WAHA right away; the work continues in the background.
    void this.incoming
      .handleWahaEvent(req.body)
      .catch((err) => this.log.error(`Event failed: ${(err as Error).message}`))
    return { ok: true }
  }

  private validSignature(raw: Buffer, signature: string): boolean {
    const expected = createHmac('sha512', env.WAHA_WEBHOOK_HMAC_KEY).update(raw).digest()
    const given = Buffer.from(signature.trim(), 'hex')
    return given.length === expected.length && timingSafeEqual(given, expected)
  }
}
