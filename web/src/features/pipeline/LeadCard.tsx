import { useDraggable } from '@dnd-kit/core'
import { Calendar, Phone } from 'lucide-react'
import { StatusBadge } from '@/components/StatusBadge'
import type { Customer, Lead } from '@/data/types'
import { useRequiredTenant } from '@/hooks/useTenant'
import { formatDate, formatMoney } from '@/lib/format'
import { displayPhone } from '@/lib/phone'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

interface ViewProps {
  lead: Lead
  customer: Customer | undefined
  className?: string
}

/** Presentational card, shared by the board and the drag overlay. */
export function LeadCardView({ lead, customer, className }: ViewProps) {
  const { conversations, messages } = useRequiredTenant()
  const conversation = conversations.find((c) => c.id === lead.conversationId)
  // What to show under the name: a note typed by hand, else the AI overview, else the last words of the customer.
  const lastCustomerText =
    messages
      .filter((m) => m.conversationId === lead.conversationId && m.sender === 'customer')
      .sort((a, b) => b.createdAt - a.createdAt)[0]?.body ?? ''
  const line = lead.description || conversation?.summary?.need || lastCustomerText
  const next = conversation && ['needs_manager', 'waiting_customer'].includes(conversation.status) ? conversation.status : null
  return (
    <div
      className={cn(
        'min-w-0 overflow-hidden rounded-lg border bg-card p-3 text-left text-sm shadow-xs transition-shadow hover:shadow-sm',
        lead.lost && 'opacity-70',
        className,
      )}
    >
      <p className="truncate font-medium">{customer?.name ?? t('Unknown customer')}</p>
      {line && <p className="mt-0.5 line-clamp-2 text-muted-foreground">{line}</p>}
      {next && !lead.lost && <StatusBadge status={next as never} className="mt-1.5 h-auto max-w-full whitespace-normal py-0.5 text-left text-xs leading-tight" />}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Phone className="size-3" />
          {customer ? displayPhone(customer.phone) : '—'}
        </span>
        <span className="inline-flex items-center gap-1">
          <Calendar className="size-3" />
          {formatDate(lead.createdAt)}
        </span>
      </div>
      {lead.value !== null && (
        <p className="mt-2 text-sm font-semibold">{formatMoney(lead.value)}</p>
      )}
    </div>
  )
}

interface Props extends ViewProps {
  onOpen: (leadId: string) => void
  draggable: boolean
}

export function LeadCard({ lead, customer, onOpen, draggable }: Props) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: lead.id,
    disabled: !draggable,
  })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      aria-label={`${t('Open lead')}: ${customer?.name ?? t('Unknown customer')}`}
      onClick={() => onOpen(lead.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen(lead.id)
        else listeners?.onKeyDown?.(e)
      }}
      className={cn(
        'block w-full cursor-grab rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing',
        isDragging && 'opacity-30',
      )}
    >
      <LeadCardView lead={lead} customer={customer} />
    </div>
  )
}
