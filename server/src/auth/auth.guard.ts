import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { AuthService } from './auth.service.js'
import { type AuthedRequest, IS_PUBLIC, parseCookies, SESSION_COOKIE } from './auth.types.js'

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
    return true
  }
}
