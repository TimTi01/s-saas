import { Loader2 } from 'lucide-react'
import { Link } from 'react-router'
import { SimpleSelect } from '@/components/SimpleSelect'
import { StageBadge } from '@/components/StageBadge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { STAGES, STAGE_LABEL } from '@/data/constants'
import type { LeadEvent, StageId } from '@/data/types'
import { useRequiredTenant } from '@/hooks/useTenant'
import { formatDate, formatDateTime, formatMoney } from '@/lib/format'
import { displayPhone } from '@/lib/phone'
import { run } from '@/lib/errors'
import { SummaryFields } from '@/features/conversations/SummaryPanel'
import { useSummary } from '@/features/conversations/useSummary'
import { markLeadLost, moveLead, reopenLead } from '@/services/leads.service'
import { t } from '@/i18n'

const STAGE_OPTIONS = STAGES.map((s) => ({
  value: s.id,
  get label() {
    return s.label
  },
}))

function describe(e: LeadEvent): string {
  switch (e.kind) {
    case 'created':
      return t('Lead created')
    case 'stage_changed':
      return t('Moved from {from} to {to}', {
        from: e.fromStage ? STAGE_LABEL[e.fromStage] : '—',
        to: e.toStage ? STAGE_LABEL[e.toStage] : '—',
      })
    case 'marked_lost':
      return t('Marked as lost')
    case 'reopened':
      return t('Returned to the pipeline')
  }
}

interface Props {
  leadId: string | null
  onClose: () => void
}

export function LeadDetailsSheet({ leadId, onClose }: Props) {
  const { leads, customers, conversations, leadEvents, messages } = useRequiredTenant()
  const lead = leads.find((l) => l.id === leadId)
  const customer = customers.find((c) => c.id === lead?.customerId)
  const customerConversations = conversations.filter((c) => c.customerId === lead?.customerId)
  const { summary, loading: summaryLoading } = useSummary(
    customerConversations[0]?.id,
    Boolean(lead) && messages.filter((m) => m.conversationId === customerConversations[0]?.id).length >= 2,
  )
  const history = leadEvents
    .filter((e) => e.leadId === leadId)
    .sort((a, b) => b.at - a.at)

  return (
    <Sheet open={Boolean(lead)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-md">
        {lead && (
          <>
            <SheetHeader>
              <SheetTitle>{customer?.name ?? t('Unknown customer')}</SheetTitle>
              <SheetDescription>{lead.description || summary?.need || ''}</SheetDescription>
            </SheetHeader>

            <div className="space-y-5 p-4 pt-0">
              <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted-foreground">{t('Stage')}</dt>
                <dd>
                  {lead.lost ? (
                    <StageBadge lead={lead} />
                  ) : (
                    <SimpleSelect<StageId>
                      value={lead.stage}
                      onValueChange={(s) => run(moveLead(lead.id, s))}
                      options={STAGE_OPTIONS}
                      className="w-full"
                      aria-label={t('Pipeline stage')}
                    />
                  )}
                </dd>
                <dt className="text-muted-foreground">{t('Phone')}</dt>
                <dd>{customer ? displayPhone(customer.phone) : '—'}</dd>
                <dt className="text-muted-foreground">{t('Created')}</dt>
                <dd>{formatDate(lead.createdAt)}</dd>
                {lead.value !== null && (
                  <>
                    <dt className="text-muted-foreground">{t('Value')}</dt>
                    <dd>{formatMoney(lead.value)}</dd>
                  </>
                )}
              </dl>

              <div className="flex flex-wrap gap-2">
                {customer && (
                  <Button render={<Link to={`/customers/${customer.id}`} />} variant="outline" size="sm">
                    {t('Customer')}
                  </Button>
                )}
                {lead.lost ? (
                  <Button size="sm" onClick={() => run(reopenLead(lead.id))}>
                    {t('Return to pipeline')}
                  </Button>
                ) : (
                  <Button variant="destructive" size="sm" onClick={() => run(markLeadLost(lead.id))}>
                    {t('Mark as lost')}
                  </Button>
                )}
              </div>

              <Separator />

              <section className="space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  {t('Chat summary')}
                  {summaryLoading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label={t('Updating')} />}
                </h3>
                {summary ? (
                  <SummaryFields summary={summary} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {summaryLoading ? t('Preparing…') : t('The summary appears once the customer and the AI have exchanged messages.')}
                  </p>
                )}
              </section>

              <Separator />

              <section className="space-y-2">
                <h3 className="text-sm font-semibold">{t('Related conversations')}</h3>
                {customerConversations.length === 0 && (
                  <p className="text-sm text-muted-foreground">{t('No conversations yet.')}</p>
                )}
                {customerConversations.map((c) => (
                  <Link
                    key={c.id}
                    to={`/conversations/${c.id}`}
                    className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm hover:bg-muted"
                  >
                    <span>{t('WhatsApp chat')}</span>
                    <span className="text-muted-foreground">{t('Open')}</span>
                  </Link>
                ))}
              </section>

              <Separator />

              <section className="space-y-3">
                <h3 className="text-sm font-semibold">{t('Activity history')}</h3>
                <ol className="space-y-3 border-l pl-4">
                  {history.map((e) => (
                    <li key={e.id} className="relative text-sm">
                      <span className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-primary" aria-hidden />
                      <p>{describe(e)}</p>
                      <p className="text-xs text-muted-foreground">
                        {t(e.by.name)} · {formatDateTime(e.at)}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
