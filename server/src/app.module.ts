import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { AdminModule } from './admin/admin.module.js'
import { AiModule } from './ai/ai.module.js'
import { AuthModule } from './auth/auth.module.js'
import { ConversationsModule } from './conversations/conversations.module.js'
import { CustomersModule } from './customers/customers.module.js'
import { LeadsModule } from './leads/leads.module.js'
import { MediaModule } from './media/media.module.js'
import { NotificationsModule } from './notifications/notifications.service.js'
import { SchedulerModule } from './scheduler/scheduler.service.js'
import { SettingsModule } from './settings/settings.module.js'
import { SnapshotModule } from './snapshot/snapshot.module.js'
import { StoreModule } from './store/store.module.js'
import { SystemModule } from './system/system.module.js'
import { UsageModule } from './usage/usage.service.js'
import { WebhookModule } from './whatsapp/webhook.module.js'

@Module({
  imports: [
    // Generous global limit; the login route sets a stricter one.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 600 }]),
    StoreModule,
    SchedulerModule,
    UsageModule,
    NotificationsModule,
    AuthModule,
    AdminModule,
    CustomersModule,
    ConversationsModule,
    LeadsModule,
    MediaModule,
    AiModule,
    WebhookModule,
    SettingsModule,
    SnapshotModule,
    SystemModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
