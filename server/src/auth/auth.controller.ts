import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import type { Response } from 'express'
import { z } from 'zod'
import { ZodPipe } from '../common/zod.pipe.js'
import type { SessionUser } from '../common/types.js'
import { env } from '../config/env.js'
import { AuthService } from './auth.service.js'
import { AllowAdmin, CurrentUser, Public, SESSION_COOKIE } from './auth.types.js'

const loginSchema = z.object({
  identifier: z.string().min(1, 'Enter your username or email.').max(200),
  password: z.string().min(1, 'Enter your password.').max(500),
})
type LoginBody = z.infer<typeof loginSchema>

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  // Slows down password guessing: 8 attempts per minute per client.
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async login(
    @Body(new ZodPipe(loginSchema)) body: LoginBody,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: SessionUser }> {
    const { token, user } = await this.auth.login(body.identifier, body.password)
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.COOKIE_SECURE,
      path: '/',
      maxAge: WEEK_MS,
    })
    return { user }
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response): { ok: true } {
    res.clearCookie(SESSION_COOKIE, { path: '/' })
    return { ok: true }
  }

  @AllowAdmin()
  @Get('me')
  me(@CurrentUser() user: SessionUser): { user: SessionUser } {
    return { user }
  }
}
