import { Badge } from '@/components/ui/badge'
import { STATUS_LABEL } from '@/data/constants'
import type { ConversationStatus } from '@/data/types'
import { cn } from '@/lib/utils'

const STYLES: Record<ConversationStatus, string> = {
  ai_working: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  needs_manager: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  manager_handling: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  waiting_customer: 'bg-muted text-muted-foreground',
  closed: 'bg-muted text-muted-foreground/70',
}

export function StatusBadge({
  status,
  className,
}: {
  status: ConversationStatus
  className?: string
}) {
  return (
    <Badge variant="secondary" className={cn('font-medium', STYLES[status], className)}>
      {STATUS_LABEL[status]}
    </Badge>
  )
}
