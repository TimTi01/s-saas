import type { TenantData } from '@/hooks/useTenant'
import { addDaysToKey, dayKey, formatDayLabel } from '@/lib/format'

/**
 * Metric definitions (also listed in README):
 * - inProgress: customers with at least one open lead that is not yet in "Sale".
 * - newConversationsToday: conversations created today.
 * - leadsToday: leads created today.
 * - salesLast30Days: leads now in "Sale" that reached it in the last 30 days.
 * "Today" and all day buckets use the service time zone (Asia/Bangkok by default, chosen in the admin panel).
 */
export interface Kpis {
  inProgress: number
  newConversationsToday: number
  leadsToday: number
  salesLast30Days: number
}

export interface SeriesPoint {
  date: string
  label: string
  conversations: number
  leads: number
  sales: number
}

/** The part of a company's data the analytics are computed from. */
export type AnalyticsData = Pick<TenantData, 'conversations' | 'leads' | 'leadEvents'>

/** Timestamp at which a lead entered "Sale", or null if it is not a sale. */
function saleTimestamps(t: AnalyticsData): number[] {
  const result: number[] = []
  for (const lead of t.leads) {
    if (lead.stage !== 'sale' || lead.lost) continue
    const at = t.leadEvents
      .filter((e) => e.leadId === lead.id && e.toStage === 'sale')
      .reduce((max, e) => Math.max(max, e.at), 0)
    result.push(at || lead.createdAt)
  }
  return result
}

export function computeKpis(t: AnalyticsData, now = Date.now()): Kpis {
  const today = dayKey(now)
  const open = new Set(
    t.leads.filter((l) => !l.lost && l.stage !== 'sale').map((l) => l.customerId),
  )
  const cutoff = now - 30 * 24 * 60 * 60 * 1000
  return {
    inProgress: open.size,
    newConversationsToday: t.conversations.filter((c) => dayKey(c.createdAt) === today).length,
    leadsToday: t.leads.filter((l) => dayKey(l.createdAt) === today).length,
    salesLast30Days: saleTimestamps(t).filter((at) => at >= cutoff).length,
  }
}

export function computeSeries(t: AnalyticsData, fromKey: string, toKey: string): SeriesPoint[] {
  const points = new Map<string, SeriesPoint>()
  for (let key = fromKey; key <= toKey; key = addDaysToKey(key, 1)) {
    points.set(key, { date: key, label: formatDayLabel(key), conversations: 0, leads: 0, sales: 0 })
    if (points.size > 400) break
  }
  for (const c of t.conversations) {
    const p = points.get(dayKey(c.createdAt))
    if (p) p.conversations += 1
  }
  for (const l of t.leads) {
    const p = points.get(dayKey(l.createdAt))
    if (p) p.leads += 1
  }
  for (const at of saleTimestamps(t)) {
    const p = points.get(dayKey(at))
    if (p) p.sales += 1
  }
  return [...points.values()]
}
