import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/api/client'
import { SimpleSelect } from '@/components/SimpleSelect'
import { refresh } from '@/data/store'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { reportError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { useApi } from './useApi'
import { t } from '@/i18n'

interface FollowUp {
  enabled: boolean
  stepsHours: number[]
  windowStart: string
  windowEnd: string
}

interface AuditEntry {
  id: string
  at: number
  adminName: string
  action: string
  companyName: string | null
}

const ACTION: Record<string, string> = {
  view_chats: 'opened the chat list',
  view_conversation: 'read a conversation',
  view_analytics: 'opened the analytics',
  edit_company_info: 'edited the company information',
  create_invite: 'created an invitation',
  revoke_invite: 'cancelled an invitation',
  edit_config: 'changed the service settings',
}

export function AdminSettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Service settings" description="Rules for the whole service and the record of what administrators did." />
      <TimezoneCard />
      <FollowUpCard />
      <AuditCard />
    </div>
  )
}

interface TimezoneInfo {
  current: string
  options: { id: string; label: string }[]
}

function TimezoneCard() {
  const { data, error, loading, reload } = useApi<TimezoneInfo>('/admin/timezone')
  const [saving, setSaving] = useState(false)

  async function change(id: string) {
    setSaving(true)
    try {
      await api('PUT', '/admin/timezone', { timezone: id })
      toast.success(t('Saved.'))
      reload()
      await refresh(true)
    } catch (err) {
      reportError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Time zone')}</CardTitle>
        <CardDescription>
          {t('One time zone for the whole service. It decides when a day starts (analytics, "today", daily limits), the follow-up sending window, and the date and time the AI knows. Earlier AI usage stays on the days it was recorded.')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading && !data && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label={t('Loading')} />}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {data && (
          <SimpleSelect
            value={data.current}
            onValueChange={(v) => void change(v)}
            options={data.options.map((o) => ({ value: o.id, label: o.label }))}
            disabled={saving}
            className="w-64"
            aria-label={t('Time zone')}
          />
        )}
      </CardContent>
    </Card>
  )
}

function FollowUpCard() {
  const { data, error, loading, reload } = useApi<FollowUp>('/admin/follow-up')
  const [draft, setDraft] = useState<FollowUp | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (data) setDraft(data)
  }, [data])

  async function save() {
    if (!draft) return
    setSaving(true)
    try {
      await api('PUT', '/admin/follow-up', draft)
      toast.success(t('Saved.'))
      reload()
    } catch (err) {
      reportError(err)
    } finally {
      setSaving(false)
    }
  }

  const steps = draft?.stepsHours ?? []
  const setStep = (i: number, value: string) =>
    setDraft((d) => d && { ...d, stepsHours: d.stepsHours.map((h, idx) => (idx === i ? Number(value) || 0 : h)) })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Follow-up messages')}</CardTitle>
        <CardDescription>
          {t('If a customer goes silent after an AI message, the AI writes one short, personal reminder inside the same conversation: never more than one per day, only inside the sending window (company time), at most 3 per silence. It stops for good when the customer writes (a new silence then starts), asks to be left alone, a manager takes over, or the lead is lost or sold. A reminder that is more than 2 hours late (for example after the server was down) is dropped instead of sent. Turn it on only when you are ready: unsolicited messages from an unofficial WhatsApp number can get the number blocked.')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && !draft && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label={t('Loading')} />}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {draft && (
          <>
            <div className="flex items-center gap-3">
              <Switch checked={draft.enabled} onCheckedChange={(v) => setDraft({ ...draft, enabled: v })} id="fu-enabled" />
              <Label htmlFor="fu-enabled">{t('Follow-ups enabled')}</Label>
            </div>
            <div className="space-y-1.5">
              <Label>{t('Hours of silence before each follow-up (counted from the previous message)')}</Label>
              <div className="flex flex-wrap gap-2">
                {steps.map((h, i) => (
                  <Input
                    key={i}
                    type="number"
                    min={1}
                    max={720}
                    className="w-24"
                    aria-label={t('Follow-up {n}, hours', { n: i + 1 })}
                    value={h}
                    onChange={(e) => setStep(i, e.target.value)}
                  />
                ))}
                {steps.length < 3 && (
                  <Button variant="outline" onClick={() => setDraft({ ...draft, stepsHours: [...steps, 24] })}>
                    {t('Add a step')}
                  </Button>
                )}
                {steps.length > 1 && (
                  <Button variant="ghost" onClick={() => setDraft({ ...draft, stepsHours: steps.slice(0, -1) })}>
                    {t('Remove the last')}
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {t('With the "one per day" rule a step shorter than 24 hours after the previous follow-up waits until a day has passed.')}
              </p>
            </div>
            <div className="flex flex-wrap gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="fu-start">{t('Sending window starts')}</Label>
                <Input id="fu-start" type="time" value={draft.windowStart} onChange={(e) => setDraft({ ...draft, windowStart: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fu-end">{t('Sending window ends')}</Label>
                <Input id="fu-end" type="time" value={draft.windowEnd} onChange={(e) => setDraft({ ...draft, windowEnd: e.target.value })} />
              </div>
            </div>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="animate-spin" data-icon="inline-start" />}
              {t('Save')}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function AuditCard() {
  const { data, error } = useApi<AuditEntry[]>('/admin/audit')
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Audit log')}</CardTitle>
        <CardDescription>{t('Who looked at or changed what. Repeated openings within 10 minutes count once.')}</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        {error && <p className="p-4 text-sm text-destructive">{error}</p>}
        {data && data.length === 0 && <p className="p-4 text-sm text-muted-foreground">{t('Nothing yet.')}</p>}
        {data && data.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('When')}</TableHead>
                <TableHead>{t('Administrator')}</TableHead>
                <TableHead>{t('Action')}</TableHead>
                <TableHead>{t('Company')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="text-muted-foreground">{formatDateTime(a.at)}</TableCell>
                  <TableCell>{a.adminName}</TableCell>
                  <TableCell>{t(ACTION[a.action] ?? a.action)}</TableCell>
                  <TableCell>{a.companyName ? <Badge variant="secondary">{a.companyName}</Badge> : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
