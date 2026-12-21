import { Controller, Get, Module, Query } from '@nestjs/common'
import { AllowAdmin, CurrentUser } from '../auth/auth.types.js'
import { getTimezone } from '../config/timezone.js'
import { emptySettings, type SessionUser } from '../common/types.js'
import { DataStore } from '../store/data-store.js'

/**
 * One call returns everything the signed-in user's company owns. The UI keeps
 * it in memory and asks again when `revision` has changed. Fine for a test with
 * a few hundred conversations; replace with paged endpoints for bigger data.
 */
@Controller('snapshot')
class SnapshotController {
  constructor(private readonly store: DataStore) {}

  @AllowAdmin()
  @Get()
  async get(@CurrentUser() user: SessionUser, @Query('rev') rev?: string) {
    const revision = this.store.revision
    if (rev !== undefined && Number(rev) === revision) return { revision, changed: false }

    const { companyId } = user
    const own = <K extends 'customers' | 'conversations' | 'messages' | 'leads' | 'leadEvents'>(
      name: K,
    ) => this.store.table(name).list({ companyId } as never)

    const [company, settingsRow, customers, conversations, messages, leads, leadEvents, notifications] =
      await Promise.all([
        this.store.table('companies').get(companyId),
        this.store.table('settings').get(companyId),
        own('customers'),
        own('conversations'),
        own('messages'),
        own('leads'),
        own('leadEvents'),
        this.store.table('notifications').list({ companyId }),
      ])

    const companyName = company?.name ?? 'Company'
    // The company information for the AI is internal: customers of the service never see it.
    const settings = {
      companyName: settingsRow?.companyName ?? emptySettings(companyName).companyName,
    }

    return {
      revision,
      changed: true,
      user,
      company: company ?? { id: companyId, name: companyName },
      settings,
      timezone: getTimezone(),
      customers,
      conversations,
      messages,
      leads,
      leadEvents,
      notifications: notifications.sort((a, b) => b.createdAt - a.createdAt).slice(0, 100),
    }
  }
}

@Module({ controllers: [SnapshotController] })
export class SnapshotModule {}
