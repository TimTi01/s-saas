import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { SimpleSelect } from '@/components/SimpleSelect'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { CONVERSATION_STATUSES } from '@/data/constants'
import type { ConversationStatus, Message } from '@/data/types'
import { useRequiredTenant } from '@/hooks/useTenant'
import { formatListDate } from '@/lib/format'
import { displayPhone, phoneKey } from '@/lib/phone'
import { cn } from '@/lib/utils'
import { NewConversationDialog } from './NewConversationDialog'
import { t } from '@/i18n'

type StatusFilter = ConversationStatus | 'all'

const FILTER_OPTIONS = [
  { value: 'all' as StatusFilter, label: 'All statuses' },
  ...CONVERSATION_STATUSES.map((s) => ({ value: s.id as StatusFilter, label: s.label })),
]

export function ConversationsPage() {
  const { conversations, customers, messages } = useRequiredTenant()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [dialogOpen, setDialogOpen] = useState(false)

  const rows = useMemo(() => {
    const customerById = new Map(customers.map((c) => [c.id, c]))
    const lastMessage = new Map<string, Message>()
    for (const m of messages) {
      if (m.sender === 'system') continue
      const prev = lastMessage.get(m.conversationId)
      if (!prev || m.createdAt > prev.createdAt) lastMessage.set(m.conversationId, m)
    }
    const q = query.trim().toLowerCase()
    const qDigits = phoneKey(q)
    return conversations
      .filter((c) => status === 'all' || c.status === status)
      .map((c) => ({ conversation: c, customer: customerById.get(c.customerId), last: lastMessage.get(c.id) }))
      .filter(({ customer }) => {
        if (!q) return true
        if (!customer) return false
        return (
          (customer.name ?? '').toLowerCase().includes(q) ||
          (qDigits.length > 0 && phoneKey(customer.phone).includes(qDigits))
        )
      })
      .sort((a, b) => b.conversation.lastMessageAt - a.conversation.lastMessageAt)
  }, [conversations, customers, messages, query, status])

  const unreadCount = conversations.filter((c) => c.unread).length

  return (
    <div className="space-y-5">
      <PageHeader
        title="Conversations"
        description={unreadCount > 0 ? t('{n} unread', { n: unreadCount }) : t('All caught up')}
        actions={
          <Button onClick={() => setDialogOpen(true)}>
            <Plus data-icon="inline-start" />
            {t('New conversation')}
          </Button>
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder={t('Search by name or phone')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t('Search conversations')}
          />
        </div>
        <SimpleSelect
          value={status}
          onValueChange={setStatus}
          options={FILTER_OPTIONS}
          className="w-full sm:w-52"
          aria-label={t('Filter by status')}
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={conversations.length === 0 ? t('No conversations yet') : t('No conversations found')}
          description={
            conversations.length === 0
              ? t('Create the first conversation to let the AI assistant start working.')
              : t('Try a different search or status filter.')
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Customer')}</TableHead>
                <TableHead className="hidden md:table-cell">{t('Phone number')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className="hidden lg:table-cell">{t('Last message')}</TableHead>
                <TableHead className="hidden text-right sm:table-cell">{t('Date')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ conversation, customer, last }) => {
                const unread = conversation.unread
                return (
                  <TableRow
                    key={conversation.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/conversations/${conversation.id}`)}
                  >
                    <TableCell className="max-w-56">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn('size-2 shrink-0 rounded-full', unread ? 'bg-primary' : 'bg-transparent')}
                          aria-hidden
                        />
                        <div className="min-w-0">
                          <Link
                            to={`/conversations/${conversation.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className={cn('block truncate hover:underline', unread ? 'font-semibold' : 'font-medium')}
                          >
                            {customer?.name ?? t('Unknown customer')}
                            {unread && <span className="sr-only"> ({t('unread')})</span>}
                          </Link>
                          <span className="block truncate text-xs text-muted-foreground md:hidden">
                            {customer ? displayPhone(customer.phone) : ''}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {customer ? displayPhone(customer.phone) : '—'}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={conversation.status} />
                    </TableCell>
                    <TableCell
                      className={cn(
                        'hidden max-w-xs truncate lg:table-cell',
                        unread ? 'font-medium text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {last ? last.body : <span className="italic">{t('No messages yet')}</span>}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'hidden text-right whitespace-nowrap sm:table-cell',
                        unread ? 'font-medium' : 'text-muted-foreground',
                      )}
                    >
                      {formatListDate(conversation.lastMessageAt)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <NewConversationDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  )
}
