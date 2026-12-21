import { useDroppable } from '@dnd-kit/core'
import type { Customer, Lead, StageId } from '@/data/types'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'
import { LeadCard } from './LeadCard'
import { t } from '@/i18n'

interface Props {
  stage: { id: StageId; label: string }
  leads: Lead[]
  customers: Map<string, Customer>
  onOpen: (leadId: string) => void
}

export function KanbanColumn({ stage, leads, customers, onOpen }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id })
  const total = leads.reduce((sum, l) => sum + (l.value ?? 0), 0)

  return (
    <section
      aria-label={`${stage.label}, ${leads.length}`}
      className="flex w-72 shrink-0 snap-start flex-col rounded-xl bg-muted/50 sm:w-auto sm:min-w-0 sm:flex-1"
    >
      <header className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <h2 className="text-sm font-semibold">{stage.label}</h2>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {total > 0 && <span>{formatMoney(total)}</span>}
          <span className="grid min-w-5 place-items-center rounded-full bg-background px-1.5 py-0.5 font-medium">
            {leads.length}
          </span>
        </span>
      </header>
      <div
        ref={setNodeRef}
        className={cn(
          'm-1.5 mt-0 flex min-h-32 flex-1 flex-col gap-2 rounded-lg p-1.5 transition-colors',
          isOver && 'bg-primary/10 ring-2 ring-primary/30',
        )}
      >
        {leads.map((lead) => (
          <LeadCard
            key={lead.id}
            lead={lead}
            customer={customers.get(lead.customerId)}
            onOpen={onOpen}
            draggable
          />
        ))}
        {leads.length === 0 && (
          <p className="grid flex-1 place-items-center py-6 text-xs text-muted-foreground">
            {t('Drop a lead here')}
          </p>
        )}
      </div>
    </section>
  )
}
