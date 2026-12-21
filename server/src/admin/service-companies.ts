import { Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import { DataStore } from '../store/data-store.js'

/**
 * Administrators have no company of their own. Accounts created earlier were attached to a
 * placeholder company; mark every company that only holds administrators as such a placeholder.
 */
@Injectable()
export class ServiceCompanies implements OnModuleInit {
  private readonly log = new Logger('ServiceCompanies')

  constructor(private readonly store: DataStore) {}

  async onModuleInit(): Promise<void> {
    const [companies, users] = await Promise.all([this.store.table('companies').list(), this.store.table('users').list()])
    for (const c of companies) {
      if (c.service) continue
      const own = users.filter((u) => u.companyId === c.id)
      if (own.length > 0 && own.every((u) => u.role === 'admin')) {
        await this.store.table('companies').update(c.id, { service: true })
        this.log.log(`"${c.name}" holds only administrators: hidden from the client list.`)
      }
    }
  }
}
