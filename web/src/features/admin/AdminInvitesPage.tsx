import { Check, Copy, Loader2, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/api/client'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { reportError } from '@/lib/errors'
import { formatListDate } from '@/lib/format'
import { useApi } from './useApi'
import { t } from '@/i18n'

interface Invite {
  id: string
  label: string
  createdAt: number
  expiresAt: number
  usedAt: number | null
  usedBy: string | null
  status: 'active' | 'used' | 'expired'
}

export function AdminInvitesPage() {
  const { data, error, loading, reload } = useApi<Invite[]>('/admin/invites')
  const [label, setLabel] = useState('')
  const [days, setDays] = useState('7')
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  async function create() {
    setBusy(true)
    try {
      const res = await api<{ token: string }>('POST', '/admin/invites', { label, days: Number(days) || 7 })
      setLink(`${window.location.origin}/register?token=${res.token}`)
      setCopied(false)
      setLabel('')
      reload()
    } catch (err) {
      reportError(err)
    } finally {
      setBusy(false)
    }
  }

  async function revoke(id: string) {
    try {
      await api('POST', `/admin/invites/${id}/revoke`)
      toast.success(t('The invitation was cancelled.'))
      reload()
    } catch (err) {
      reportError(err)
    }
  }

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      toast.error(t('Could not copy. Select the link and copy it by hand.'))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invitations"
        description="A new client signs up only through a link created here. The link works once and expires."
      />

      <Card>
        <CardHeader>
          <CardTitle>{t('New invitation')}</CardTitle>
          <CardDescription>
            {t('Whoever opens the link creates their company and an account (never an administrator account).')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="inv-label">{t('Note (who is it for)')}</Label>
              <Input id="inv-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('Windows company, Phuket')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-days">{t('Valid for (days)')}</Label>
              <Input id="inv-days" type="number" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} />
            </div>
            <Button onClick={create} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <Plus data-icon="inline-start" />}
              {t('Create link')}
            </Button>
          </div>
          {link && (
            <div className="space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
              <p className="text-sm font-medium">{t('Copy the link now: it is shown only once.')}</p>
              <div className="flex gap-2">
                <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label={t('Invitation link')} />
                <Button variant="outline" onClick={copy}>
                  {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
                  {copied ? t('Copied') : t('Copy')}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('All invitations')}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {loading && !data && <Loader2 className="m-4 size-5 animate-spin text-muted-foreground" aria-label={t('Loading')} />}
          {error && <p className="p-4 text-sm text-destructive">{error}</p>}
          {data && data.length === 0 && <p className="p-4 text-sm text-muted-foreground">{t('No invitations yet.')}</p>}
          {data && data.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('Note')}</TableHead>
                  <TableHead>{t('Status')}</TableHead>
                  <TableHead>{t('Created')}</TableHead>
                  <TableHead>{t('Expires')}</TableHead>
                  <TableHead>{t('Used by')}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>{i.label || '—'}</TableCell>
                    <TableCell>
                      <Badge variant={i.status === 'active' ? 'default' : 'secondary'}>{t(i.status)}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{formatListDate(i.createdAt)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatListDate(i.expiresAt)}</TableCell>
                    <TableCell>{i.usedBy ?? '—'}</TableCell>
                    <TableCell className="text-right">
                      {i.status === 'active' && (
                        <Button variant="ghost" size="sm" onClick={() => revoke(i.id)}>
                          {t('Cancel')}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
