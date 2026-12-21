import { ArrowLeft, Phone } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { StageBadge } from '@/components/StageBadge'
import { StatusBadge } from '@/components/StatusBadge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CHANNEL_LABEL } from '@/data/constants'
import { useRequiredTenant } from '@/hooks/useTenant'
import { formatDate, formatListDate, formatMoney, initials } from '@/lib/format'
import { displayPhone } from '@/lib/phone'
import { t } from '@/i18n'

export function CustomerPage() {
  const { id } = useParams()
  const { customers, conversations, leads } = useRequiredTenant()
  const customer = customers.find((c) => c.id === id)

  if (!customer) {
    return (
      <EmptyState
        title={t('Customer not found')}
        description={t('They may have been removed, or they belong to another company.')}
        action={
          <Button render={<Link to="/customers" />} variant="outline">
            {t('Back to customers')}
          </Button>
        }
      />
    )
  }

  const customerConversations = conversations
    .filter((c) => c.customerId === customer.id)
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt)
  const customerLeads = leads
    .filter((l) => l.customerId === customer.id)
    .sort((a, b) => b.createdAt - a.createdAt)

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button render={<Link to="/customers" />} variant="ghost" size="icon" aria-label={t('Back to customers')}>
          <ArrowLeft />
        </Button>
        <Avatar size="lg">
          <AvatarFallback>{initials(customer.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {customer.name ?? t('Unknown customer')}
          </h1>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Phone className="size-3.5" />
            {displayPhone(customer.phone)} · {t('customer since')} {formatDate(customer.createdAt)}
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('Conversations')} ({customerConversations.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {customerConversations.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('No conversations yet.')}</p>
            )}
            {customerConversations.map((c) => (
              <Link
                key={c.id}
                to={`/conversations/${c.id}`}
                className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-muted"
              >
                <span className="flex items-center gap-2">
                  <Badge variant="outline">{CHANNEL_LABEL[c.channel]}</Badge>
                  <StatusBadge status={c.status} />
                </span>
                <span className="text-sm text-muted-foreground">{formatListDate(c.lastMessageAt)}</span>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('Leads')} ({customerLeads.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {customerLeads.length === 0 && <p className="text-sm text-muted-foreground">{t('No leads yet.')}</p>}
            {customerLeads.map((l) => (
              <Link
                key={l.id}
                to={`/pipeline?lead=${l.id}`}
                className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-muted"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{l.description}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(l.createdAt)}
                    {l.value !== null && ` · ${formatMoney(l.value)}`}
                  </span>
                </span>
                <StageBadge lead={l} />
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
