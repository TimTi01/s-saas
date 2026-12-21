import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Post,
  Res,
} from '@nestjs/common'
import type { Response } from 'express'
import { CurrentUser } from '../auth/auth.types.js'
import type { SessionUser } from '../common/types.js'
import { DataStore } from '../store/data-store.js'
import { WhatsappSessions } from './whatsapp-sessions.service.js'
import { WhatsappError, WhatsappGateway } from './whatsapp.gateway.js'

/** Lets each company link its own WhatsApp number from the Settings page. */
@Controller('whatsapp')
export class WhatsappConnectionController {
  constructor(
    private readonly whatsapp: WhatsappGateway,
    private readonly sessions: WhatsappSessions,
    private readonly store: DataStore,
  ) {}

  private unreachable(err: unknown): never {
    if (err instanceof WhatsappError) {
      throw new BadRequestException(
        'The WhatsApp service (WAHA) did not respond. Check that it is running and try again.',
      )
    }
    throw err
  }

  @Get('status')
  async status(@CurrentUser() user: SessionUser) {
    const session = await this.sessions.sessionOf(user.companyId)
    if (!session) return { status: 'NOT_CONNECTED', phone: null, pushName: null }
    try {
      const info = await this.whatsapp.getSession(session)
      return info ?? { status: 'NOT_CONNECTED', phone: null, pushName: null }
    } catch (err) {
      return this.unreachable(err)
    }
  }

  /** Creates the company's session if needed and starts it. A QR code is available afterwards. */
  @Post('connect')
  @HttpCode(200)
  async connect(@CurrentUser() user: SessionUser) {
    const session = await this.sessions.ensure(user.companyId)
    try {
      return await this.whatsapp.connectSession(session)
    } catch (err) {
      return this.unreachable(err)
    }
  }

  @Get('qr')
  async qr(@CurrentUser() user: SessionUser, @Res() res: Response) {
    const session = await this.sessions.sessionOf(user.companyId)
    if (!session) throw new NotFoundException('Not connected yet.')
    let png: Buffer | null
    try {
      png = await this.whatsapp.qrImage(session)
    } catch (err) {
      return this.unreachable(err)
    }
    if (!png) throw new NotFoundException('No QR code available right now.')
    res.setHeader('Content-Type', 'image/png')
    res.setHeader('Cache-Control', 'no-store')
    res.send(png)
  }

  /** Unlinks the number so that another WhatsApp account can be connected. */
  @Post('disconnect')
  @HttpCode(200)
  async disconnect(@CurrentUser() user: SessionUser) {
    const session = await this.sessions.sessionOf(user.companyId)
    if (!session) return { ok: true }
    try {
      if (await this.whatsapp.getSession(session)) await this.whatsapp.logoutSession(session)
    } catch (err) {
      return this.unreachable(err)
    }
    // Chat ids belong to the account that was linked. They are looked up again from the
    // phone number the next time a message is sent, so a new account works with the same customers.
    const conversations = await this.store.table('conversations').list({ companyId: user.companyId })
    for (const c of conversations) {
      if (c.externalChatId) await this.store.table('conversations').update(c.id, { externalChatId: null })
    }
    return { ok: true }
  }
}
