import { ChevronDown, Loader2, Sparkles } from 'lucide-react'
import type { ConversationSummary } from '@/data/types'
import { t } from '@/i18n'
import { formatTime } from '@/lib/format'

const FIELDS: { key: keyof ConversationSummary; label: string }[] = [
  { key: 'need', label: 'What the customer needs' },
  { key: 'discussed', label: 'Discussed' },
  { key: 'stage', label: 'Where the deal is' },
  { key: 'objections', label: 'Doubts and objections' },
  { key: 'agreed', label: 'Agreed' },
  { key: 'nextStep', label: 'Next step' },
]

const isEmpty = (v: unknown) => typeof v !== 'string' || !v.trim() || v.trim() === '-'

/** The fields of an overview, as a list. Fields that are not known yet are left out. */
export function SummaryFields({ summary }: { summary: ConversationSummary }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[11rem_1fr]">
      {FIELDS.filter((f) => !isEmpty(summary[f.key])).map((f) => (
        <div key={f.key} className="contents">
          <dt className="text-muted-foreground">{t(f.label)}</dt>
          <dd>{String(summary[f.key])}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A folded block above the message box: the next step in one line, everything else on demand. */
export function SummaryPanel({ summary, loading }: { summary: ConversationSummary | undefined; loading: boolean }) {
  if (!summary && !loading) return null
  return (
    <details className="group border-t bg-muted/30 px-4 py-2 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 select-none">
        <Sparkles className="size-4 shrink-0 text-primary" />
        <span className="font-medium">{t('Chat summary')}</span>
        {summary && !isEmpty(summary.nextStep) && (
          <span className="min-w-0 flex-1 truncate text-muted-foreground">· {summary.nextStep}</span>
        )}
        {!summary && <span className="flex-1 text-muted-foreground">{t('Preparing…')}</span>}
        {loading && <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-label={t('Updating')} />}
        <ChevronDown className="ml-auto size-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      {summary && (
        <div className="mt-3 space-y-2 pb-1">
          <SummaryFields summary={summary} />
          <p className="text-xs text-muted-foreground">
            {t('Written by the AI from the chat; updated when you open it.')} {formatTime(summary.at)}
          </p>
        </div>
      )}
    </details>
  )
}
