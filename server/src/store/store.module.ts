import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common'
import { env } from '../config/env.js'
import { DataStore } from './data-store.js'
import { JsonDataStore } from './json-data-store.js'

@Injectable()
class StoreLifecycle implements OnApplicationShutdown {
  constructor(@Inject(DataStore) private readonly store: DataStore) {}

  async onApplicationShutdown() {
    if (this.store instanceof JsonDataStore) await this.store.flush()
  }
}

@Global()
@Module({
  providers: [
    {
      provide: DataStore,
      // Swap this factory to switch to PostgreSQL later.
      useFactory: () => JsonDataStore.open(env.DATA_DIR),
    },
    StoreLifecycle,
  ],
  exports: [DataStore],
})
export class StoreModule {}
