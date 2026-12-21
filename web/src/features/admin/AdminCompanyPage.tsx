import { ArrowLeft, Eye, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { api } from '@/api/client'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import type { Message } from '@/data/types'
import { AnalyticsView } from '@/features/analytics/AnalyticsPage'
import { MessageBubble } from '@/features/conversations/ConversationPage'
import { reportError } from '@/lib/errors'
import { dayKey, formatDate, formatListDate } from '@/lib/format'
import { displayPhone } from '@/lib/phone'
import type { AnalyticsData } from '@/services/analytics.service'
import { formatTokens } from './AdminCompaniesPage'
import { useApi } from './useApi'
import { t } from '@/i18n'

interface CompanyDetail {
  id: string
  name: string
  settings: { companyName: string; knowledge: string }
  users: { id: string; name: string; email: string; username: string; role: string }[]
  leads: number
  whatsapp: { status: string | null; phone: string | null; error?: string }
  usage: {
    id: string
    day: string
    model: string
    requests: number
    promptCacheHit: number
    promptCacheMiss: number
    completion: number
  }[]
}

interface ChatSummary {
  id: string
  customerName: string | null
  customerPhone: string
  status: string
  controlMode: string
  lastMessageAt: number
  messages: number
  lastMessage: string | null
}

interface ChatDetail {
  id: string
  status: string
  controlMode: string
  initialContext: string | null
  customer: { name: string | null; phone: string }
  messages: Message[]
}

export function AdminCompanyPage() {
  const { id } = useParams()
  const { data, error, loading, reload } = useApi<CompanyDetail>(id ? `/admin/companies/${id}` : null)

  if (!id) return null
  return (
    <div className="space-y-6">
      <PageHeader
        title={data?.name ?? t('Company')}
        description="Administrator view. Chats are read-only and every opening is written to the audit log."
        actions={
          <Button render={<Link to="/admin" />} variant="outline">
            <ArrowLeft /> {t('All clients')}
          </Button>
        }
      />
      {loading && !data && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label={t('Loading')} />}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {data && (
        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">{t('Overview')}</TabsTrigger>
            <TabsTrigger value="analytics">{t('Analytics')}</TabsTrigger>
            <TabsTrigger value="chats">{t('Chats')}</TabsTrigger>
            <TabsTrigger value="info">{t('Company information')}</TabsTrigger>
          </TabsList>
          <TabsContent value="overview">
            <Overview data={data} />
          </TabsContent>
          <TabsContent value="analytics">
            <Analytics companyId={id} />
          </TabsContent>
          <TabsContent value="chats">
            <Chats companyId={id} />
          </TabsContent>
          <TabsContent value="info">
            <Info data={data} onSaved={reload} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}

function Overview({ data }: { data: CompanyDetail }) {
  const total = data.usage.reduce(
    (a, u) => ({
      requests: a.requests + u.requests,
      tokens: a.tokens + u.promptCacheHit + u.promptCacheMiss + u.completion,
    }),
    { requests: 0, tokens: 0 },
  )
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>WhatsApp</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          {data.whatsapp.error ? (
            <p className="text-destructive">{t('The WhatsApp service did not answer.')}</p>
          ) : (
            <>
              <p>
                {t('Status')}: <Badge variant={data.whatsapp.status === 'WORKING' ? 'default' : 'secondary'}>{data.whatsapp.status ?? t('unknown')}</Badge>
              </p>
              {data.whatsapp.phone && <p>{t('Number')}: {displayPhone(`+${data.whatsapp.phone}`)}</p>}
            </>
          )}
          <p className="pt-2 text-muted-foreground">{t('Open leads')}: {data.leads}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t('AI usage (last 30 days)')}</CardTitle>
          <CardDescription>
            {t('Money and charts:')} <Link to="/admin/costs" className="underline">{t('AI costs')}</Link>.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm">
          {total.requests} {t('requests')}, {formatTokens(total.tokens)} {t('tokens')}
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t('Users')}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead>
                <TableHead>{t('Username')}</TableHead>
                <TableHead>{t('Email')}</TableHead>
                <TableHead>{t('Role')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>{u.name}</TableCell>
                  <TableCell>{u.username}</TableCell>
                  <TableCell>{u.email}</TableCell>
                  <TableCell>
                    <Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>{u.role}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

/** The same Analytics the client sees in their own cabinet. */
function Analytics({ companyId }: { companyId: string }) {
  const { data, error, loading } = useApi<AnalyticsData>(`/admin/companies/${companyId}/analytics`)
  return (
    <div>
      {loading && !data && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label={t('Loading')} />}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {data && (
        <AnalyticsView
          tenant={data}
          title={null}
          description="The same numbers the client sees on their Analytics page. Days follow {tz} time."
        />
      )}
    </div>
  )
}

function Chats({ companyId }: { companyId: string }) {
  const list = useApi<ChatSummary[]>(`/admin/companies/${companyId}/conversations`)
  const [openId, setOpenId] = useState<string | null>(null)
  const chat = useApi<ChatDetail>(openId ? `/admin/companies/${companyId}/conversations/${openId}` : null)

  if (openId) {
    return (
      <div className="space-y-3">
        <Button variant="outline" onClick={() => setOpenId(null)}>
          <ArrowLeft /> {t('Back to the list')}
        </Button>
        {chat.loading && !chat.data && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label={t('Loading')} />}
        {chat.error && <p className="text-sm text-destructive">{chat.error}</p>}
        {chat.data && (
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                {chat.data.customer.name ?? displayPhone(chat.data.customer.phone)}
                <Badge variant="secondary">{chat.data.status}</Badge>
                <Badge variant="outline">{chat.data.controlMode === 'ai' ? t('AI in control') : t('Manager in control')}</Badge>
              </CardTitle>
              <CardDescription className="flex items-center gap-1">
                <Eye className="size-3.5" /> {t('Read-only.')} {displayPhone(chat.data.customer.phone)}
                {chat.data.initialContext ? ` · ${t('Note for the AI')}: ${chat.data.initialContext}` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {chat.data.messages.map((m, i, all) => {
                const newDay = i === 0 || dayKey(all[i - 1].createdAt) !== dayKey(m.createdAt)
                return (
                  <div key={m.id} className="space-y-3">
                    {newDay && <div className="text-center text-xs text-muted-foreground">{formatDate(m.createdAt)}</div>}
                    <MessageBubble message={m} />
                  </div>
                )
              })}
            </CardContent>
          </Card>
        )}
      </div>
    )
  }

  return (
    <Card>
      <CardContent className="overflow-x-auto p-0">
        {list.loading && !list.data && <Loader2 className="m-4 size-5 animate-spin text-muted-foreground" aria-label={t('Loading')} />}
        {list.error && <p className="p-4 text-sm text-destructive">{list.error}</p>}
        {list.data && list.data.length === 0 && <p className="p-4 text-sm text-muted-foreground">{t('No chats yet.')}</p>}
        {list.data && list.data.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Customer')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead>{t('Last message')}</TableHead>
                <TableHead className="text-right">{t('Messages')}</TableHead>
                <TableHead>{t('When')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.map((c) => (
                <TableRow key={c.id} className="cursor-pointer" onClick={() => setOpenId(c.id)}>
                  <TableCell className="font-medium">{c.customerName ?? displayPhone(c.customerPhone)}</TableCell>
                  <TableCell>
                    <Badge variant={c.status === 'needs_manager' ? 'destructive' : 'secondary'}>{c.status}</Badge>
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-muted-foreground">{c.lastMessage ?? '—'}</TableCell>
                  <TableCell className="text-right">{c.messages}</TableCell>
                  <TableCell className="text-muted-foreground">{formatListDate(c.lastMessageAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

function Info({ data, onSaved }: { data: CompanyDetail; onSaved: () => void }) {
  const [name, setName] = useState(data.settings.companyName)
  const [text, setText] = useState(data.settings.knowledge)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    setName(data.settings.companyName)
    setText(data.settings.knowledge)
  }, [data.settings.companyName, data.settings.knowledge])
  const dirty = name !== data.settings.companyName || text !== data.settings.knowledge

  async function save() {
    setSaving(true)
    try {
      await api('PUT', `/admin/companies/${data.id}/info`, { companyName: name, knowledge: text })
      toast.success(t('Saved. The AI uses it from its next reply.'))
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
        <CardTitle>{t('What the AI knows about this company')}</CardTitle>
        <CardDescription>
          {t('Free text. Write what a new sales manager would need: what the company sells, prices and what affects them, payment, delivery, warranty, working hours, contacts, answers to common questions, the tone to use and what must never be promised. The customer of the service cannot see or change this text.')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="company-name">{t('Company name (the AI introduces itself with it)')}</Label>
          <Input id="company-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="knowledge">{t('Company information')}</Label>
          <Textarea
            id="knowledge"
            rows={22}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('Example:\nWe sell and install plastic windows in Phuket.\nPrice: from 120 USD per m². The exact price depends on size and glass. A manager prepares the quote.\nPayment: 50% deposit, the rest after installation.\nNever promise dates; installation takes 2-4 weeks after the measurement.')}
          />
          <p className="text-xs text-muted-foreground">{text.length.toLocaleString()} / 60,000 {t('characters')}</p>
        </div>
        <Button onClick={save} disabled={!dirty || saving || !name.trim()}>
          {saving && <Loader2 className="animate-spin" data-icon="inline-start" />}
          {t('Save')}
        </Button>
      </CardContent>
    </Card>
  )
}
