import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Res } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import type { Response } from 'express'
import { z } from 'zod'
import { AuthService } from '../auth/auth.service.js'
import { Public, SESSION_COOKIE } from '../auth/auth.types.js'
import type { SessionUser } from '../common/types.js'
import { KeyedMutex, newId } from '../common/util.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { env } from '../config/env.js'
import { DataStore } from '../store/data-store.js'
import { hashToken } from './admin.service.js'

const registerSchema = z.object({
  token: z.string().min(10).max(200),
  companyName: z.string().trim().min(2, 'Enter the company name.').max(120),
  name: z.string().trim().min(2, 'Enter your name.').max(120),
  email: z.string().trim().email('Enter a valid email.').max(200),
  username: z
    .string()
    .trim()
    .min(3, 'The username needs at least 3 characters.')
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/, 'Use letters, digits, dots, dashes and underscores only.'),
  password: z.string().min(8, 'The password needs at least 8 characters.').max(200),
})

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/** Sign-up through an invitation link created by an administrator. There is no open registration. */
@Controller('auth')
export class RegistrationController {
  private readonly mutex = new KeyedMutex()

  constructor(
    private readonly store: DataStore,
    private readonly auth: AuthService,
  ) {}

  private async findInvite(token: string) {
    const invite = await this.store.table('invites').findOne({ tokenHash: hashToken(token) })
    if (!invite) return { error: 'This invitation link is not valid.' as const }
    if (invite.usedAt) return { error: 'This invitation link was already used.' as const }
    if (invite.expiresAt < Date.now()) return { error: 'This invitation link has expired.' as const }
    return { invite }
  }

  @Public()
  @Get('invite/:token')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async check(@Param('token') token: string) {
    const found = await this.findInvite(token)
    return 'invite' in found ? { valid: true } : { valid: false, reason: found.error }
  }

  @Public()
  @Post('register')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async register(
    @Body(new ZodPipe(registerSchema)) body: z.infer<typeof registerSchema>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: SessionUser }> {
    await this.mutex.run('register', async () => {
      const found = await this.findInvite(body.token)
      const invite = 'invite' in found ? found.invite : null
      if (!invite) throw new BadRequestException('error' in found ? found.error : 'Invalid invitation.')

      const companies = this.store.table('companies')
      const nameTaken = (await companies.list()).some(
        (c) => c.name.toLowerCase() === body.companyName.toLowerCase(),
      )
      if (nameTaken) throw new BadRequestException('A company with this name already exists. Choose another name.')

      const company = { id: newId('c'), name: body.companyName }
      try {
        // Checks the email and username first, so nothing is created if they are taken.
        await this.auth.createUser({
          companyId: company.id,
          name: body.name,
          email: body.email,
          username: body.username,
          password: body.password,
        })
      } catch (err) {
        throw new BadRequestException((err as Error).message)
      }
      await companies.insert(company)
      await this.store
        .table('settings')
        .insert({ id: company.id, companyId: company.id, companyName: company.name, knowledge: '' })
      await this.store
        .table('invites')
        .update(invite.id, { usedAt: Date.now(), usedByCompanyId: company.id })
    })

    const { token, user } = await this.auth.login(body.username, body.password)
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.COOKIE_SECURE,
      path: '/',
      maxAge: WEEK_MS,
    })
    return { user }
  }
}
