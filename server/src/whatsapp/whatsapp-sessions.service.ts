import { BadRequestException, Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import type { Company, Id } from '../common/types.js'
import { env } from '../config/env.js'
import { DataStore } from '../store/data-store.js'

/**
 * Which WAHA session belongs to which company. Every company gets its own
 * session (and so its own WhatsApp number). One company can still use the
 * original session from .env: that is how installations from before this feature keep working.
 */
@Injectable()
export class WhatsappSessions implements OnModuleInit {
  private readonly log = new Logger('WhatsappSessions')

  constructor(private readonly store: DataStore) {}

  /** The company that owned the single shared number before every company got its own. */
  private async legacyOwner(): Promise<Company | null> {
    // Placeholder companies of administrators never own a WhatsApp number.
    const companies = (await this.store.table('companies').list()).filter((c) => !c.service)
    if (env.WHATSAPP_COMPANY) {
      const wanted = env.WHATSAPP_COMPANY.toLowerCase()
      return (
        companies.find((c) => c.id === env.WHATSAPP_COMPANY || c.name.toLowerCase() === wanted) ?? null
      )
    }
    return companies.length === 1 ? companies[0] : null
  }

  async onModuleInit(): Promise<void> {
    const companies = await this.store.table('companies').list()
    if (companies.some((c) => c.whatsappSession === env.WAHA_SESSION)) return
    const owner = await this.legacyOwner()
    if (owner && !owner.whatsappSession) {
      await this.store.table('companies').update(owner.id, { whatsappSession: env.WAHA_SESSION })
      this.log.log(`WhatsApp session "${env.WAHA_SESSION}" assigned to "${owner.name}".`)
    }
  }

  /** The session of a company, or null if it has not connected a number yet. */
  async sessionOf(companyId: Id): Promise<string | null> {
    return (await this.store.table('companies').get(companyId))?.whatsappSession ?? null
  }

  /** Like sessionOf, but explains the problem to the user when there is none. */
  async require(companyId: Id): Promise<string> {
    const session = await this.sessionOf(companyId)
    if (!session) {
      throw new BadRequestException('WhatsApp is not connected. Open Settings and scan the QR code.')
    }
    return session
  }

  /** The company that owns a session, or null for a session nobody uses. */
  async companyOf(session: string): Promise<Id | null> {
    return (await this.store.table('companies').findOne({ whatsappSession: session }))?.id ?? null
  }

  /** Gives the company a session name, once. */
  async ensure(companyId: Id): Promise<string> {
    const existing = await this.sessionOf(companyId)
    if (existing) return existing
    // Company ids are letters, digits and underscores: valid as a WAHA session name.
    const name = companyId.replace(/[^A-Za-z0-9_-]/g, '')
    await this.store.table('companies').update(companyId, { whatsappSession: name })
    return name
  }
}
