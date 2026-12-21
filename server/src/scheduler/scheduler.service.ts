import { Global, Injectable, Logger, Module, type OnApplicationShutdown } from '@nestjs/common'

/**
 * Runs background jobs at a fixed interval inside the API process (no extra service).
 * A job never overlaps with its own previous run, and one failing job does not stop the others.
 * Jobs must read their "what is due" state from the data store, not from memory,
 * so that a restart of the server loses nothing.
 */
@Injectable()
export class Scheduler implements OnApplicationShutdown {
  private readonly log = new Logger('Scheduler')
  private readonly timers: NodeJS.Timeout[] = []

  every(name: string, intervalMs: number, job: () => Promise<void>): void {
    let running = false
    const timer = setInterval(() => {
      if (running) return
      running = true
      job()
        .catch((err) => this.log.error(`Job "${name}" failed: ${(err as Error).message}`))
        .finally(() => {
          running = false
        })
    }, intervalMs)
    timer.unref()
    this.timers.push(timer)
    this.log.log(`Job "${name}" runs every ${Math.round(intervalMs / 1000)} s.`)
  }

  onApplicationShutdown(): void {
    this.timers.forEach(clearInterval)
  }
}

@Global()
@Module({ providers: [Scheduler], exports: [Scheduler] })
export class SchedulerModule {}
