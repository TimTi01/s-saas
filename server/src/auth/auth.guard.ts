import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { AuthService } from './auth.service.js'
import { type AuthedRequest, ALLOW_ADMIN, IS_ADMIN, IS_PUBLIC, parseCookies, SESSION_COOKIE } from './auth.types.js'

/** Applied to every route. Routes marked @Public() are skipped. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) return true

    const req = context.switchToHttp().getRequest<AuthedRequest>()
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE]
    const user = token ? await this.auth.userFromToken(token) : null
    if (!user) throw new UnauthorizedException('Please log in.')
    req.user = user
    const adminOnly = this.reflector.getAllAndOverride<boolean>(IS_ADMIN, [
      context.getHandler(),
      context.getClass(),
    ])
    if (adminOnly && user.role !== 'admin') throw new ForbiddenException('Administrators only.')
    // An administrator has no company of their own: outside the admin area they may only use the
    // few calls the app itself needs (who am I, the page data, files, service status).
    if (user.role === 'admin' && !adminOnly) {
      const allowed = this.reflector.getAllAndOverride<boolean>(ALLOW_ADMIN, [context.getHandler(), context.getClass()])
      if (!allowed) throw new ForbiddenException('Administrators work in the admin area.')
    }
    return true
  }
}
