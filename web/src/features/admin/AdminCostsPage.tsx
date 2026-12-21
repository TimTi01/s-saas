import { CircleDollarSign, Loader2, MessagesSquare, RefreshCw, TriangleAlert, Wallet, Zap } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { api } from '@/api/client'
import { PageHeader } from '@/components/PageHeader'
import { SimpleSelect } from '@/components/SimpleSelect'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { reportError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { formatTokens } from './AdminCompaniesPage'
import { useApi } from './useApi'
import { t, translateStored } from '@/i18n'

const CURRENCIES = ['USD', 'EUR', 'THB', 'RUB', 'AUD', 'GBP', 'CNY'] as const
type Currency = (typeof CURRENCIES)[number]
const CURRENCY_NAME: Record<Currency, string> = {
  USD: 'US dollar',
  EUR: 'Euro',
  THB: 'Thai baht',
  RUB: 'Russian ruble',
  AUD: 'Australian dollar',
  GBP: 'British pound',
  CNY: 'Chinese yuan',
}

interface Price {
  cacheHit: number
  cacheMiss: number
  output: number
  isDefault: boolean
}

interface Report {
  days: number
  settings: { displayCurrency: Currency; manualRates: Partial<Record<Currency, number>>; prices: Record<string, Price> }
  fx: { rates: Record<string, number>; fetchedAt: number | null; error: string | null }
  balance:
    | { state: 'no_key' }
    | { state: 'error'; message: string }
    | { state: 'ok'; available: boolean; infos: { currency: string; total: number; granted: number; toppedUp: number }[] }
  totals: {
    requests: number
    tokensHit: number
    tokensMiss: number
    tokensOut: number
    costUsd: number
    aiReplies: number
    customerMessages: number
    managerMessages: number
  }
  byDay: { day: string; costUsd: number; tokens: number; requests: number; customer: number; ai: number }[]
  byCompany: {
    id: string
    name: string
    requests: number
    tokensHit: number
    tokensMiss: number
    tokensOut: number
    costUsd: number
    aiReplies: number
    customerMessages: number
    managerMessages: number
    costPerReplyUsd: number | null
  }[]
  byModel: { model: string; requests: number; tokens: number; costUsd: number }[]
}

const TOOLTIP_STYLE = {
  background: 'var(--popover)',
  color: 'var(--popover-foreground)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  fontSize: 12,
}
const AXIS_TICK = { fill: 'var(--muted-foreground)', fontSize: 12 }

export function AdminCostsPage() {
  const [days, setDays] = useState('30')
  const { data, error, loading, reload } = useApi<Report>(`/admin/costs?days=${days}`)
  const [currency, setCurrency] = useState<Currency>('USD')
  useEffect(() => {
    if (data) setCurrency(data.settings.displayCurrency)
  }, [data])

  // Units of the shown currency per US dollar: a rate typed by hand wins over the downloaded one.
  const rate = useMemo(() => {
    if (!data) return null
    if (currency === 'USD') return 1
    return data.settings.manualRates[currency] ?? data.fx.rates[currency] ?? null
  }, [data, currency])
  const effective: Currency = rate === null ? 'USD' : currency
  const factor = rate === null ? 1 : rate

  const money = (usd: number) => formatMoney(usd * factor, effective)

  async function changeCurrency(next: Currency) {
    setCurrency(next)
    if (!data) return
    try {
      await saveSettings({ ...data.settings, displayCurrency: next })
    } catch (err) {
      reportError(err)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI costs"
        description="What the AI spends, per company and day. Amounts are estimates from token counts and the prices entered below."
        actions={
          <>
            <SimpleSelect
              aria-label={t('Period')}
              value={days}
              onValueChange={setDays}
              options={[
                { value: '7', label: 'Last 7 days' },
                { value: '30', label: 'Last 30 days' },
                { value: '90', label: 'Last 90 days' },
              ]}
              className="w-36"
            />
            <SimpleSelect
              aria-label={t('Currency')}
              value={currency}
              onValueChange={(v) => void changeCurrency(v)}
              options={CURRENCIES.map((c) => ({ value: c, label: `${c} · ${t(CURRENCY_NAME[c])}` }))}
              className="w-52"
            />
          </>
        }
      />

      {loading && !data && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label={t('Loading')} />}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {data && (
        <>
          {data.fx.error && (
            <Notice>
              {translateStored(data.fx.error)}{' '}
              {data.fx.fetchedAt
                ? t('Showing the last rates we have (from {date}).', { date: formatDateTime(data.fx.fetchedAt) })
                : t('No rates are available yet.')}{' '}
              {t('You can type rates by hand in the table below.')}
            </Notice>
          )}
          {currency !== 'USD' && rate === null && (
            <Notice>{t('No rate for {cur} is available, so amounts are shown in USD. Enter a rate by hand below.', { cur: currency })}</Notice>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi icon={<CircleDollarSign className="size-4" />} label={t('Total cost')} value={money(data.totals.costUsd)} hint={t('{n} AI requests', { n: data.totals.requests.toLocaleString() })} />
            <Kpi
              icon={<MessagesSquare className="size-4" />}
              label={t('AI replies')}
              value={data.totals.aiReplies.toLocaleString()}
              hint={t('{n} customer messages', { n: data.totals.customerMessages.toLocaleString() })}
            />
            <Kpi
              icon={<Zap className="size-4" />}
              label={t('Cost per AI reply')}
              value={data.totals.aiReplies ? money(data.totals.costUsd / data.totals.aiReplies) : '—'}
              hint={t('Includes requests that gave no reply')}
            />
            <Kpi
              icon={<Wallet className="size-4" />}
              label={t('Tokens')}
              value={formatTokens(data.totals.tokensHit + data.totals.tokensMiss + data.totals.tokensOut)}
              hint={t('{n}% of the input came from cache (cheaper)', { n: cacheShare(data) })}
            />
          </div>

          <BalanceCard balance={data.balance} money={money} rates={data.fx.rates} manual={data.settings.manualRates} />

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t('Cost per day')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full" role="img" aria-label={t('Bar chart of the AI cost per day')}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.byDay.map((d) => ({ ...d, label: shortDay(d.day), cost: d.costUsd * factor }))} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: 'var(--border)' }} minTickGap={24} />
                      <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => formatMoney(v, effective, true)} />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        cursor={{ fill: 'var(--muted)', opacity: 0.5 }}
                        formatter={(v) => [formatMoney(Number(v), effective), t('Cost')]}
                      />
                      <Bar dataKey="cost" name={t('Cost')} fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('Messages per day')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full" role="img" aria-label={t('Line chart of customer messages and AI replies per day')}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.byDay.map((d) => ({ ...d, label: shortDay(d.day) }))} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: 'var(--border)' }} minTickGap={24} />
                      <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ stroke: 'var(--border)' }} />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                      <Line type="monotone" dataKey="customer" name={t('Customer messages')} stroke="var(--chart-2)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                      <Line type="monotone" dataKey="ai" name={t('AI replies')} stroke="var(--chart-1)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t('By company')}</CardTitle>
              <CardDescription>{t('The same numbers as the charts, in a table.')}</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('Company')}</TableHead>
                    <TableHead className="text-right">{t('AI requests')}</TableHead>
                    <TableHead className="text-right">{t('Tokens: new input / cached / output')}</TableHead>
                    <TableHead className="text-right">{t('Customer msgs')}</TableHead>
                    <TableHead className="text-right">{t('AI replies')}</TableHead>
                    <TableHead className="text-right">{t('Manager msgs')}</TableHead>
                    <TableHead className="text-right">{t('Cost')}</TableHead>
                    <TableHead className="text-right">{t('Per AI reply')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.byCompany.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-muted-foreground">
                        {t('Nothing in this period yet.')}
                      </TableCell>
                    </TableRow>
                  )}
                  {data.byCompany.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell className="text-right">{c.requests}</TableCell>
                      <TableCell className="text-right">
                        {formatTokens(c.tokensMiss)} / {formatTokens(c.tokensHit)} / {formatTokens(c.tokensOut)}
                      </TableCell>
                      <TableCell className="text-right">{c.customerMessages}</TableCell>
                      <TableCell className="text-right">{c.aiReplies}</TableCell>
                      <TableCell className="text-right">{c.managerMessages}</TableCell>
                      <TableCell className="text-right font-medium">{money(c.costUsd)}</TableCell>
                      <TableCell className="text-right">{c.costPerReplyUsd === null ? '—' : money(c.costPerReplyUsd)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {data.byCompany.length > 1 && (
            <Card>
              <CardHeader>
                <CardTitle>{t('Cost by company')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="w-full" style={{ height: Math.max(160, data.byCompany.length * 40 + 30) }} role="img" aria-label={t('Bar chart of cost per company')}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={data.byCompany.map((c) => ({ name: c.name, cost: c.costUsd * factor }))} margin={{ top: 0, right: 16, bottom: 0, left: 8 }}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatMoney(v, effective, true)} />
                      <YAxis type="category" dataKey="name" tick={AXIS_TICK} tickLine={false} axisLine={false} width={120} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'var(--muted)', opacity: 0.5 }} formatter={(v) => [formatMoney(Number(v), effective), t('Cost')]} />
                      <Bar dataKey="cost" name={t('Cost')} fill="var(--chart-1)" radius={[0, 4, 4, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}

          <PricingCard data={data} onSaved={reload} />
          <RatesCard data={data} onSaved={reload} />
        </>
      )}
    </div>
  )
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  )
}

function Kpi({ icon, label, value, hint }: { icon: ReactNode; label: string; value: string; hint: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription className="flex items-center gap-1.5">
          {icon} {label}
        </CardDescription>
        <CardTitle className="text-2xl">{value}</CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{hint}</CardContent>
    </Card>
  )
}

function BalanceCard({
  balance,
  money,
  rates,
  manual,
}: {
  balance: Report['balance']
  money: (usd: number) => string
  rates: Record<string, number>
  manual: Report['settings']['manualRates']
}) {
  const toUsd = (amount: number, cur: string) => {
    if (cur === 'USD') return amount
    const r = manual[cur as Currency] ?? rates[cur]
    return r ? amount / r : null
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('DeepSeek account balance')}</CardTitle>
        <CardDescription>{t('Read live from DeepSeek with the service key: what is left to spend.')}</CardDescription>
      </CardHeader>
      <CardContent className="text-sm">
        {balance.state === 'no_key' && <p className="text-muted-foreground">{t('No DeepSeek key is set on the server.')}</p>}
        {balance.state === 'error' && <p className="text-destructive">{translateStored(balance.message)}</p>}
        {balance.state === 'ok' && (
          <div className="space-y-1">
            {!balance.available && <Badge variant="destructive">{t('The account cannot be used (balance is empty?)')}</Badge>}
            {balance.infos.map((b) => {
              const usd = toUsd(b.total, b.currency)
              return (
                <p key={b.currency}>
                  <strong>
                    {b.total.toLocaleString(undefined, { maximumFractionDigits: 2 })} {b.currency}
                  </strong>
                  {usd !== null && b.currency !== 'USD' ? <span className="text-muted-foreground"> ({t('about')} {money(usd)})</span> : null}
                  <span className="text-muted-foreground">
                    {' '}
                    · {t('topped up')} {b.toppedUp.toLocaleString(undefined, { maximumFractionDigits: 2 })}, {t('granted')} {b.granted.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </span>
                </p>
              )
            })}
            {balance.infos.length === 0 && <p className="text-muted-foreground">{t('DeepSeek returned no balance information.')}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

async function saveSettings(settings: Report['settings']): Promise<void> {
  const prices: Record<string, { cacheHit: number; cacheMiss: number; output: number }> = {}
  for (const [model, p] of Object.entries(settings.prices)) {
    prices[model] = { cacheHit: p.cacheHit, cacheMiss: p.cacheMiss, output: p.output }
  }
  await api('PUT', '/admin/costs/settings', {
    displayCurrency: settings.displayCurrency,
    manualRates: settings.manualRates,
    prices,
  })
}

function PricingCard({ data, onSaved }: { data: Report; onSaved: () => void }) {
  const [draft, setDraft] = useState<Record<string, { cacheHit: string; cacheMiss: string; output: string }>>({})
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    setDraft(
      Object.fromEntries(
        Object.entries(data.settings.prices).map(([m, p]) => [m, { cacheHit: String(p.cacheHit), cacheMiss: String(p.cacheMiss), output: String(p.output) }]),
      ),
    )
  }, [data.settings.prices])

  const set = (model: string, key: 'cacheHit' | 'cacheMiss' | 'output', value: string) =>
    setDraft((d) => ({ ...d, [model]: { ...d[model], [key]: value } }))

  async function save() {
    const prices: Report['settings']['prices'] = {}
    for (const [model, p] of Object.entries(draft)) {
      const nums = [Number(p.cacheHit), Number(p.cacheMiss), Number(p.output)]
      if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
        reportError(new Error(t('Prices must be numbers, zero or more.')))
        return
      }
      prices[model] = { cacheHit: nums[0], cacheMiss: nums[1], output: nums[2], isDefault: false }
    }
    setSaving(true)
    try {
      await saveSettings({ ...data.settings, prices })
      toast.success(t('Prices saved. Costs are recalculated.'))
      onSaved()
    } catch (err) {
      reportError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Token prices')}</CardTitle>
        <CardDescription>
          {t("US dollars per one million tokens, entered by hand: copy them from the provider's pricing page. Rows marked \"default\" still hold a placeholder and are probably wrong.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Model')}</TableHead>
                <TableHead>{t('Input, from cache')}</TableHead>
                <TableHead>{t('Input, not cached')}</TableHead>
                <TableHead>{t('Output')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Object.entries(draft).map(([model, p]) => (
                <TableRow key={model}>
                  <TableCell className="font-medium">
                    {model}
                    {data.settings.prices[model]?.isDefault && (
                      <Badge variant="secondary" className="ml-2">
                        {t('default')}
                      </Badge>
                    )}
                  </TableCell>
                  {(['cacheHit', 'cacheMiss', 'output'] as const).map((k) => (
                    <TableCell key={k}>
                      <Input
                        type="number"
                        step="any"
                        min={0}
                        className="w-28"
                        aria-label={`${model} ${k}`}
                        value={p[k]}
                        onChange={(e) => set(model, k, e.target.value)}
                      />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Button onClick={save} disabled={saving}>
          {saving && <Loader2 className="animate-spin" data-icon="inline-start" />}
          {t('Save prices')}
        </Button>
      </CardContent>
    </Card>
  )
}

function RatesCard({ data, onSaved }: { data: Report; onSaved: () => void }) {
  const [manual, setManual] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  useEffect(() => {
    setManual(Object.fromEntries(Object.entries(data.settings.manualRates).map(([c, r]) => [c, String(r)])))
  }, [data.settings.manualRates])

  async function save() {
    const manualRates: Partial<Record<Currency, number>> = {}
    for (const c of CURRENCIES) {
      const raw = (manual[c] ?? '').trim()
      if (!raw) continue
      const n = Number(raw)
      if (!Number.isFinite(n) || n <= 0) {
        reportError(new Error(t('The {cur} rate must be a number above zero.', { cur: c })))
        return
      }
      manualRates[c] = n
    }
    setSaving(true)
    try {
      await saveSettings({ ...data.settings, manualRates })
      toast.success(t('Rates saved.'))
      onSaved()
    } catch (err) {
      reportError(err)
    } finally {
      setSaving(false)
    }
  }

  async function refresh() {
    setRefreshing(true)
    try {
      await api('POST', '/admin/costs/refresh-rates')
      onSaved()
    } catch (err) {
      reportError(err)
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Exchange rates')}</CardTitle>
        <CardDescription>
          {t('Units of the currency per one US dollar. Rates come from a free public service and refresh twice a day')}
          {data.fx.fetchedAt ? ` (${t('last')}: ${formatDateTime(data.fx.fetchedAt)})` : ''}. {t('A rate typed here wins over the downloaded one.')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Currency')}</TableHead>
                <TableHead className="text-right">{t('Downloaded')}</TableHead>
                <TableHead>{t('Your rate (optional)')}</TableHead>
                <TableHead className="text-right">{t('In use')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {CURRENCIES.filter((c) => c !== 'USD').map((c) => {
                const auto = data.fx.rates[c]
                const own = Number((manual[c] ?? '').trim())
                const inUse = (manual[c] ?? '').trim() && own > 0 ? own : auto
                return (
                  <TableRow key={c}>
                    <TableCell className="font-medium">
                      {c} <span className="text-muted-foreground">· {t(CURRENCY_NAME[c])}</span>
                    </TableCell>
                    <TableCell className="text-right">{auto ? auto.toLocaleString(undefined, { maximumFractionDigits: 4 }) : '—'}</TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        step="any"
                        min={0}
                        className="w-32"
                        placeholder={t('auto')}
                        aria-label={`${c} rate`}
                        value={manual[c] ?? ''}
                        onChange={(e) => setManual((m) => ({ ...m, [c]: e.target.value }))}
                      />
                    </TableCell>
                    <TableCell className="text-right">{inUse ? inUse.toLocaleString(undefined, { maximumFractionDigits: 4 }) : t('no rate')}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="animate-spin" data-icon="inline-start" />}
            {t('Save rates')}
          </Button>
          <Button variant="outline" onClick={refresh} disabled={refreshing}>
            {refreshing ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <RefreshCw data-icon="inline-start" />}
            {t('Download rates now')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function cacheShare(d: Report): number {
  const input = d.totals.tokensHit + d.totals.tokensMiss
  return input ? Math.round((d.totals.tokensHit / input) * 100) : 0
}

const shortDay = (key: string) => {
  const [, m, day] = key.split('-')
  return `${day}.${m}`
}

/** Amounts of a fraction of a cent need more digits than amounts of hundreds. */
function formatMoney(amount: number, currency: string, compact = false): string {
  const abs = Math.abs(amount)
  const digits = compact ? (abs >= 100 ? 0 : abs >= 1 ? 2 : abs === 0 ? 0 : 3) : abs >= 100 ? 0 : abs >= 1 ? 2 : abs >= 0.01 ? 3 : 5
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: digits }).format(amount)
}
