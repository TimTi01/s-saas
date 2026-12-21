import {
  Controller,
  HttpCode,
  Injectable,
  Logger,
  Module,
  Global,
  Param,
  Post,
  type OnModuleInit,
} from '@nestjs/common'
import { CurrentUser } from '../auth/auth.types.js'
import type { Id, NotificationKind, NotificationRow, SessionUser } from '../common/types.js'
import { newId } from '../common/util.js'
import { Scheduler } from '../scheduler/scheduler.service.js'
import { DataStore } from '../store/data-store.js'

const KEEP_PER_COMPANY = 200
const READ_TTL_MS = 3 * 24 * 60 * 60 * 1000
const ANY_TTL_MS = 30 * 24 * 60 * 60 * 1000

/** The bell: short messages for the people of a company. */
@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly log = new Logger('NotificationsService')

  constructor(
    private readonly store: DataStore,
    private readonly scheduler: Scheduler,
  ) {}

  onModuleInit(): void {
    this.scheduler.every('notifications-cleanup', 60 * 60 * 1000, () => this.cleanup())
    void this.cleanup().catch(() => undefined)
  }

  /**
   * Adds a notification. Several unread ones of the same kind about the same conversation
   * are merged into one, so a chatty customer does not flood the bell.
   */
  async notify(
    companyId: Id,
    n: { kind: NotificationKind; title: string; body?: string; conversationId?: Id | null },
  ): Promise<void> {
    try {
      const table = this.store.table('notifications')
      const conversationId = n.conversationId ?? null
      if (conversationId || n.kind === 'whatsapp') {
        const same = (await table.list({ companyId, kind: n.kind, conversationId, read: false }))[0]
        if (same) {
          await table.update(same.id, {
            title: n.title,
            body: n.body ?? '',
            createdAt: Date.now(),
          })
          return
        }
      }
      await table.insert({
        id: newId('n'),
        companyId,
        kind: n.kind,
        title: n.title,
        body: n.body ?? '',
        conversationId,
        createdAt: Date.now(),
        read: false,
      })
    } catch (err) {
      // A failed notification must never break the work that caused it.
      this.log.warn(`Could not store a notification: ${(err as Error).message}`)
    }
  }

  async markRead(companyId: Id, id: Id): Promise<void> {
    const row = await this.store.table('notifications').get(id)
    if (row && row.companyId === companyId && !row.read) {
      await this.store.table('notifications').update(id, { read: true })
    }
  }

  async markAllRead(companyId: Id): Promise<void> {
    const unread = await this.store.table('notifications').list({ companyId, read: false })
    for (const row of unread) await this.store.table('notifications').update(row.id, { read: true })
  }

  /** Drops old ones so the data file does not grow without limit. */
  async cleanup(): Promise<void> {
    const table = this.store.table('notifications')
    const all = await table.list()
    const now = Date.now()
    const doomed = new Set<Id>()
    const byCompany = new Map<Id, NotificationRow[]>()
    for (const n of all) {
      if (now - n.createdAt > ANY_TTL_MS || (n.read && now - n.createdAt > READ_TTL_MS)) doomed.add(n.id)
      else byCompany.set(n.companyId, [...(byCompany.get(n.companyId) ?? []), n])
    }
    for (const rows of byCompany.values()) {
      rows
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(KEEP_PER_COMPANY)
        .forEach((n) => doomed.add(n.id))
    }
    for (const id of doomed) await table.delete(id)
  }
}

@Controller('notifications')
class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Post('read-all')
  @HttpCode(200)
  async readAll(@CurrentUser() user: SessionUser) {
    await this.notifications.markAllRead(user.companyId)
    return { ok: true }
  }

  @Post(':id/read')
  @HttpCode(200)
  async read(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.notifications.markRead(user.companyId, id)
    return { ok: true }
  }
}

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
