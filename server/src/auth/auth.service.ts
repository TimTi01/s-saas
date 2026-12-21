import { Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { SessionUser, UserRole, UserRow } from '../common/types.js'
import { DataStore } from '../store/data-store.js'
import { hashPassword, verifyPassword } from './password.js'

// Used to spend the same time on unknown users, so response time does not reveal which usernames exist.
const DUMMY_HASH =
  'scrypt$00000000000000000000000000000000$' + '00'.repeat(64)

export function toSessionUser(u: UserRow): SessionUser {
  return {
    id: u.id,
    companyId: u.companyId,
    name: u.name,
    email: u.email,
    username: u.username,
    role: u.role ?? 'member',
  }
}

@Injectable()
export class AuthService {
  constructor(
    private readonly store: DataStore,
    private readonly jwt: JwtService,
  ) {}

  async login(identifier: string, password: string): Promise<{ token: string; user: SessionUser }> {
    const id = identifier.trim().toLowerCase()
    const users = await this.store.table('users').list()
    const user = users.find((u) => u.email.toLowerCase() === id || u.username.toLowerCase() === id)
    const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH)
    if (!user || !ok) throw new UnauthorizedException('Incorrect username or password.')
    const token = await this.jwt.signAsync({ sub: user.id })
    return { token, user: toSessionUser(user) }
  }

  async userFromToken(token: string): Promise<SessionUser | null> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token)
      const user = await this.store.table('users').get(payload.sub)
      return user ? toSessionUser(user) : null
    } catch {
      return null
    }
  }

  async createUser(input: {
    companyId: string
    name: string
    email: string
    username: string
    password: string
    role?: UserRole
  }): Promise<UserRow> {
    const users = this.store.table('users')
    const existing = await users.list()
    const taken = existing.some(
      (u) =>
        u.email.toLowerCase() === input.email.toLowerCase() ||
        u.username.toLowerCase() === input.username.toLowerCase(),
    )
    if (taken) throw new Error('A user with this email or username already exists.')
    return users.insert({
      id: `u_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
      companyId: input.companyId,
      name: input.name,
      email: input.email,
      username: input.username,
      passwordHash: await hashPassword(input.password),
      ...(input.role === 'admin' ? { role: 'admin' as const } : {}),
    })
  }
}
