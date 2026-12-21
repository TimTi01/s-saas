import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import type { SessionUser } from '../common/types.js'

export interface AuthedRequest extends Request {
  user: SessionUser
}

export const IS_ADMIN = 'isAdmin'
/** Marks a route that only service administrators may use. */
export const AdminOnly = () => SetMetadata(IS_ADMIN, true)

export const ALLOW_ADMIN = 'allowAdmin'
/** A route that both company users and administrators may call. */
export const AllowAdmin = () => SetMetadata(ALLOW_ADMIN, true)

export const IS_PUBLIC = 'isPublic'
/** Marks a route that works without a login (login page, webhook, health check). */
export const Public = () => SetMetadata(IS_PUBLIC, true)

/** The signed-in user. His companyId scopes every query. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SessionUser =>
    ctx.switchToHttp().getRequest<AuthedRequest>().user,
)

export const SESSION_COOKIE = 'sid'

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim())
  }
  return out
}
