import { Badge } from '@/components/ui/badge'
import { STAGE_LABEL } from '@/data/constants'
import type { Lead } from '@/data/types'
import { t } from '@/i18n'

export function StageBadge({ lead }: { lead: Pick<Lead, 'stage' | 'lost'> }) {
  if (lead.lost) {
    return (
      <Badge variant="secondary" className="bg-destructive/10 text-destructive">
        {t('Lost')} · {STAGE_LABEL[lead.stage]}
      </Badge>
    )
  }
  return <Badge variant="outline">{STAGE_LABEL[lead.stage]}</Badge>
}
