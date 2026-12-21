import { Injectable, Logger } from '@nestjs/common'
import {
  CURRENCIES,
  DEFAULT_PRICE,
  type ConfigRow,
  type CostSettings,
  type FxCache,
  type Id,
  type ModelPrice,
  type SessionUser,
} from '../common/types.js'
import { env } from '../config/env.js'
import { DataStore } from '../store/data-store.js'
import { AdminService } from './admin.service.js'

const DAY_MS = 24 * 60 * 60 * 1000
const FX_TTL_MS = 12 * 60 * 60 * 1000

const DEFAULT_COSTS: CostSettings = { displayCurrency: 'USD', manualRates: {}, prices: {} }

export type Balance =
  | { state: 'no_key' }
  | { state: 'error'; message: string }
  | { state: 'ok'; available: boolean; infos: { currency: string; total: number; granted: number; toppedUp: number }[] }

/** Money side of the AI: what it costs per company and day, exchange rates, the provider's balance. */
@Injectable()
export class CostsService {
  private readonly log = new Logger('CostsService')
  private balanceMemo: { at: number; value: Balance } | null = null
  private readonly dayFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: env.COMPANY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })

  constructor(
    private readonly store: DataStore,
    private readonly admin: AdminService,
  ) {}

  private async config(): Promise<ConfigRow | undefined> {
    return this.store.table('config').get('global')
  }

  async settings(): Promise<CostSettings> {
    const c = (await this.config())?.costs
    return { ...DEFAULT_COSTS, ...c, manualRates: c?.manualRates ?? {}, prices: c?.prices ?? {} }
  }

  async saveSettings(admin: SessionUser, costs: CostSettings): Promise<void> {
    const table = this.store.table('config')
    if (await table.get('global')) await table.update('global', { costs })
    else await table.insert({ id: 'global', followUp: await this.admin.followUp(), costs })
    await this.admin.audit(admin, 'edit_config', null, null)
  }

  // ---- exchange rates

  /** Rates are refreshed at most twice a day. If the service is down we keep the last ones and say so. */
  async fx(force = false): Promise<{ rates: Record<string, number>; fetchedAt: number | null; error: string | null }> {
    const cached = (await this.config())?.fx
    if (!force && cached && Date.now() - cached.fetchedAt < FX_TTL_MS) {
      return { rates: cached.rates, fetchedAt: cached.fetchedAt, error: null }
    }
    try {
      const res = await fetch(env.FX_RATES_URL, { signal: AbortSignal.timeout(8000) })
      if (!res.ok) throw new Error(`the service answered ${res.status}`)
      const data = (await res.json()) as { result?: string; rates?: Record<string, number> }
      if (data.result !== 'success' || !data.rates) throw new Error('unexpected answer')
      const rates: Record<string, number> = {}
      for (const c of CURRENCIES) if (typeof data.rates[c] === 'number') rates[c] = data.rates[c]
      rates.USD = 1
      const fresh: FxCache = { fetchedAt: Date.now(), rates }
      const table = this.store.table('config')
      if (await table.get('global')) await table.update('global', { fx: fresh })
      else await table.insert({ id: 'global', followUp: await this.admin.followUp(), fx: fresh })
      return { rates, fetchedAt: fresh.fetchedAt, error: null }
    } catch (err) {
      const message = `Could not reach the exchange-rate service (${(err as Error).message}).`
      this.log.warn(message)
      return { rates: cached?.rates ?? { USD: 1 }, fetchedAt: cached?.fetchedAt ?? null, error: message }
    }
  }

  // ---- the provider's balance

  async balance(): Promise<Balance> {
    if (!env.DEEPSEEK_API_KEY) return { state: 'no_key' }
    if (this.balanceMemo && Date.now() - this.balanceMemo.at < 60_000) return this.balanceMemo.value
    let value: Balance
    try {
      const res = await fetch(`${env.DEEPSEEK_BASE_URL}/user/balance`, {
        headers: { Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) throw new Error(`DeepSeek answered ${res.status}`)
      const data = (await res.json()) as {
        is_available?: boolean
        balance_infos?: { currency?: string; total_balance?: string; granted_balance?: string; topped_up_balance?: string }[]
      }
      value = {
        state: 'ok',
        available: data.is_available ?? true,
        infos: (data.balance_infos ?? []).map((b) => ({
          currency: b.currency ?? '?',
          total: Number(b.total_balance ?? 0),
          granted: Number(b.granted_balance ?? 0),
          toppedUp: Number(b.topped_up_balance ?? 0),
        })),
      }
    } catch (err) {
      value = { state: 'error', message: `Could not read the DeepSeek balance (${(err as Error).message}).` }
    }
    this.balanceMemo = { at: Date.now(), value }
    return value
  }

  // ---- the report

  async report(days: number) {
    const [settings, fx, balance, usage, messages, companies] = await Promise.all([
      this.settings(),
      this.fx(),
      this.balance(),
      this.store.table('usage').list(),
      this.store.table('messages').list(),
      this.store.table('companies').list(),
    ])

    const dayKeys: string[] = []
    for (let i = days - 1; i >= 0; i--) dayKeys.push(this.dayFmt.format(new Date(Date.now() - i * DAY_MS)))
    const inRange = new Set(dayKeys)

    // Every model that was used (or is configured) has a price row; unpriced ones show the default.
    const models = new Set<string>([env.DEEPSEEK_MODEL, ...usage.map((u) => u.model), ...Object.keys(settings.prices)])
    const prices: Record<string, ModelPrice & { isDefault: boolean }> = {}
    for (const m of models) {
      const own = settings.prices[m]
      prices[m] = { ...(own ?? DEFAULT_PRICE), isDefault: !own }
    }
    const costOf = (u: { model: string; promptCacheHit: number; promptCacheMiss: number; completion: number }) => {
      const p = prices[u.model] ?? { ...DEFAULT_PRICE, isDefault: true }
      return (u.promptCacheHit * p.cacheHit + u.promptCacheMiss * p.cacheMiss + u.completion * p.output) / 1_000_000
    }

    const day = new Map(dayKeys.map((d) => [d, { day: d, costUsd: 0, tokens: 0, requests: 0, customer: 0, ai: 0 }]))
    const byCompany = new Map<Id, { id: Id; name: string; requests: number; tokensHit: number; tokensMiss: number; tokensOut: number; costUsd: number; aiReplies: number; customerMessages: number; managerMessages: number }>()
    const byModel = new Map<string, { model: string; requests: number; tokens: number; costUsd: number }>()
    const company = (id: Id) => {
      let c = byCompany.get(id)
      if (!c) {
        c = {
          id,
          name: companies.find((x) => x.id === id)?.name ?? '(deleted company)',
          requests: 0, tokensHit: 0, tokensMiss: 0, tokensOut: 0, costUsd: 0, aiReplies: 0, customerMessages: 0, managerMessages: 0,
        }
        byCompany.set(id, c)
      }
      return c
    }

    for (const u of usage) {
      if (!inRange.has(u.day)) continue
      const cost = costOf(u)
      const tokens = u.promptCacheHit + u.promptCacheMiss + u.completion
      const d = day.get(u.day)!
      d.costUsd += cost
      d.tokens += tokens
      d.requests += u.requests
      const c = company(u.companyId)
      c.requests += u.requests
      c.tokensHit += u.promptCacheHit
      c.tokensMiss += u.promptCacheMiss
      c.tokensOut += u.completion
      c.costUsd += cost
      const m = byModel.get(u.model) ?? { model: u.model, requests: 0, tokens: 0, costUsd: 0 }
      m.requests += u.requests
      m.tokens += tokens
      m.costUsd += cost
      byModel.set(u.model, m)
    }
    for (const m of messages) {
      const k = this.dayFmt.format(new Date(m.createdAt))
      if (!inRange.has(k) || m.sender === 'system') continue
      const c = company(m.companyId)
      const d = day.get(k)!
      if (m.sender === 'customer') {
        c.customerMessages++
        d.customer++
      } else if (m.sender === 'ai') {
        c.aiReplies++
        d.ai++
      } else c.managerMessages++
    }

    const companyRows = [...byCompany.values()]
      .map((c) => ({ ...c, costPerReplyUsd: c.aiReplies ? c.costUsd / c.aiReplies : null }))
      .sort((a, b) => b.costUsd - a.costUsd)
    const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0)
    return {
      days,
      settings: { displayCurrency: settings.displayCurrency, manualRates: settings.manualRates, prices },
      fx,
      balance,
      totals: {
        requests: sum(companyRows, (c) => c.requests),
        tokensHit: sum(companyRows, (c) => c.tokensHit),
        tokensMiss: sum(companyRows, (c) => c.tokensMiss),
        tokensOut: sum(companyRows, (c) => c.tokensOut),
        costUsd: sum(companyRows, (c) => c.costUsd),
        aiReplies: sum(companyRows, (c) => c.aiReplies),
        customerMessages: sum(companyRows, (c) => c.customerMessages),
        managerMessages: sum(companyRows, (c) => c.managerMessages),
      },
      byDay: [...day.values()],
      byCompany: companyRows,
      byModel: [...byModel.values()].sort((a, b) => b.costUsd - a.costUsd),
    }
  }
}
