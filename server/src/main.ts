import 'reflect-metadata'
import { Logger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { raw } from 'express'
import { AppModule } from './app.module.js'
import { env } from './config/env.js'

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  // The raw body is needed to verify the WAHA webhook signature.
  rawBody: true,
})
app.setGlobalPrefix('api')
// The site is served behind a reverse proxy (nginx / Caddy): trust its client IP header.
app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use((_req: unknown, res: { setHeader(k: string, v: string): void }, next: () => void) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  next()
})
// File uploads from managers arrive as raw bytes (see ConversationsController.attach).
app.use(/^\/api\/conversations\/[^/]+\/attachments$/, raw({ type: () => true, limit: '16mb' }))
app.enableShutdownHooks()

await app.listen(env.PORT, '0.0.0.0')

const log = new Logger('Bootstrap')
log.log(`API listening on port ${env.PORT}`)
log.log(`AI replies: ${env.DEEPSEEK_API_KEY ? `on (${env.DEEPSEEK_MODEL})` : 'OFF (no DEEPSEEK_API_KEY)'}`)
log.log(`WhatsApp: WAHA at ${env.WAHA_URL}, session "${env.WAHA_SESSION}"`)
if (!env.WAHA_WEBHOOK_HMAC_KEY) {
  log.warn('WAHA_WEBHOOK_HMAC_KEY is not set: incoming WhatsApp messages will be refused.')
}
