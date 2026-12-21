import { CircleDollarSign, MessageCirclePlus, Target, UsersRound } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { COMPANY_TIMEZONE } from '@/config'
import { useRequiredTenant } from '@/hooks/useTenant'
import { addDaysToKey, dayKey } from '@/lib/format'
import { cn } from '@/lib/utils'
import { computeKpis, computeSeries, type AnalyticsData } from '@/services/analytics.service'
import { t } from '@/i18n'

type Preset = '1' | '7' | '30' | '90' | 'custom'

const PRESETS: { id: Exclude<Preset, 'custom'>; label: string }[] = [
  { id: '1', label: 'Today' },
  { id: '7', label: '7 days' },
  { id: '30', label: '30 days' },
  { id: '90', label: '90 days' },
]

const MAX_RANGE_DAYS = 366

/** The client's own Analytics page. */
export function AnalyticsPage() {
  const tenant = useRequiredTenant()
  return <AnalyticsView tenant={tenant} />
}

/** The analytics of one company. Shown to the client, and to administrators inside a client's card. */
export function AnalyticsView({
  tenant,
  title = 'Analytics',
  description = 'Calculated from your current data. Days follow {tz} time.',
}: {
  tenant: AnalyticsData
  title?: string | null
  description?: string
}) {
  const today = dayKey(Date.now())
  const [preset, setPreset] = useState<Preset>('30')
  const [from, setFrom] = useState(addDaysToKey(today, -29))
  const [to, setTo] = useState(today)

  const kpis = useMemo(() => computeKpis(tenant), [tenant])

  const rangeError = useMemo(() => {
    if (!from || !to) return t('Choose both dates.')
    if (from > to) return t('The start date must be on or before the end date.')
    if (addDaysToKey(from, MAX_RANGE_DAYS) < to) return t('Choose a period of up to {n} days.', { n: MAX_RANGE_DAYS })
    return null
  }, [from, to])

  const series = useMemo(
    () => (rangeError ? [] : computeSeries(tenant, from, to)),
    [tenant, from, to, rangeError],
  )

  const totals = series.reduce(
    (acc, p) => ({
      conversations: acc.conversations + p.conversations,
      leads: acc.leads + p.leads,
      sales: acc.sales + p.sales,
    }),
    { conversations: 0, leads: 0, sales: 0 },
  )

  function applyPreset(id: Exclude<Preset, 'custom'>) {
    setPreset(id)
    setFrom(addDaysToKey(today, -(Number(id) - 1)))
    setTo(today)
  }

  return (
    <div className="space-y-6">
      {title ? (
        <PageHeader title={title} description={t(description, { tz: COMPANY_TIMEZONE })} />
      ) : (
        <p className="text-sm text-muted-foreground">{t(description, { tz: COMPANY_TIMEZONE })}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={<UsersRound />}
          label={t('Customers in progress')}
          value={kpis.inProgress}
          note={t('Customers with an open lead before the Sale stage')}
        />
        <Kpi
          icon={<MessageCirclePlus />}
          label={t('New conversations')}
          value={kpis.newConversationsToday}
          note={t('Started today')}
        />
        <Kpi
          icon={<Target />}
          label={t('Leads created today')}
          value={kpis.leadsToday}
          note={t('Added to the pipeline today')}
        />
        <Kpi
          icon={<CircleDollarSign />}
          label={t('Completed sales')}
          value={kpis.salesLast30Days}
          note={t('Leads moved to Sale in the last 30 days')}
        />
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div>
            <CardTitle>{t('Activity')}</CardTitle>
            <CardDescription>
              {t('New conversations, new leads and completed sales per day.')}
            </CardDescription>
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Quick periods')}>
              {PRESETS.map((p) => (
                <Button
                  key={p.id}
                  size="sm"
                  variant={preset === p.id ? 'default' : 'outline'}
                  onClick={() => applyPreset(p.id)}
                  aria-pressed={preset === p.id}
                >
                  {t(p.label)}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="range-from" className="text-xs">{t('From')}</Label>
                <Input
                  id="range-from"
                  type="date"
                  className="w-40"
                  max={today}
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value)
                    setPreset('custom')
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="range-to" className="text-xs">{t('To')}</Label>
                <Input
                  id="range-to"
                  type="date"
                  className="w-40"
                  max={today}
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value)
                    setPreset('custom')
                  }}
                />
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPreset('custom')
                  setFrom(today)
                  setTo(today)
                }}
              >
                {t('Pick one day')}
              </Button>
            </div>
          </div>
          {rangeError && (
            <p role="alert" className="text-sm text-destructive">
              {rangeError}
            </p>
          )}
        </CardHeader>
        <CardContent>
          {rangeError ? (
            <div className="grid h-72 place-items-center text-sm text-muted-foreground">
              {t('Fix the period above to see the chart.')}
            </div>
          ) : (
            <>
              <div className="h-72 w-full sm:h-80" role="img" aria-label={t('Line chart of daily activity')}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      tickLine={false}
                      axisLine={{ stroke: 'var(--border)' }}
                      minTickGap={24}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--popover)',
                        color: 'var(--popover-foreground)',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                      cursor={{ stroke: 'var(--border)' }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      type="monotone"
                      dataKey="conversations"
                      name={t('New conversations')}
                      stroke="var(--chart-1)"
                      strokeWidth={2}
                      dot={series.length <= 31}
                      activeDot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="leads"
                      name={t('New leads')}
                      stroke="var(--chart-2)"
                      strokeWidth={2}
                      dot={series.length <= 31}
                      activeDot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="sales"
                      name={t('Sales')}
                      stroke="var(--chart-3)"
                      strokeWidth={2}
                      dot={series.length <= 31}
                      activeDot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                {t('In this period:')} <strong className="text-foreground">{totals.conversations}</strong>{' '}
                {t('new conversations,')} <strong className="text-foreground">{totals.leads}</strong>{' '}
                {t('new leads,')} <strong className="text-foreground">{totals.sales}</strong> {t('sales.')}
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Kpi({
  icon,
  label,
  value,
  note,
}: {
  icon: ReactNode
  label: string
  value: number
  note: string
}) {
  return (
    <Card size="sm">
      <CardContent className="flex items-start gap-3">
        <div className={cn('grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary [&_svg]:size-4.5')}>
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tracking-tight">{value}</p>
          <p className="text-xs text-muted-foreground">{note}</p>
        </div>
      </CardContent>
    </Card>
  )
}
