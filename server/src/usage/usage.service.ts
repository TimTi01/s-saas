import { Global, Injectable, Module } from '@nestjs/common'
import type { Id, UsageRow } from '../common/types.js'
import { KeyedMutex } from '../common/util.js'
import { env } from '../config/env.js'
import { DataStore } from '../store/data-store.js'
import { dayKeyOf, getTimezone } from '../config/timezone.js'

export interface TokenUsage {
  promptCacheHit: number
  promptCacheMiss: number
  completion: number
}

/** Keeps a running total of AI tokens per company, day and model. */
@Injectable()
export class UsageService {
  private readonly mutex = new KeyedMutex()

  constructor(private readonly store: DataStore) {}

  async record(companyId: Id, model: string, usage: TokenUsage): Promise<void> {
    const day = dayKeyOf(new Date())
    const id = `${companyId}|${day}|${model}`
    await this.mutex.run(id, async () => {
      const table = this.store.table('usage')
      const row = await table.get(id)
      if (row) {
        await table.update(id, {
          requests: row.requests + 1,
          promptCacheHit: row.promptCacheHit + usage.promptCacheHit,
          promptCacheMiss: row.promptCacheMiss + usage.promptCacheMiss,
          completion: row.completion + usage.completion,
        })
      } else {
        const fresh: UsageRow = { id, companyId, day, model, requests: 1, ...usage }
        await table.insert(fresh)
      }
    })
  }
}

@Global()
@Module({ providers: [UsageService], exports: [UsageService] })
export class UsageModule {}
