import type { ReactNode } from 'react'
import { t } from '@/i18n'

interface Props {
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({ title, description, action }: Props) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center">
      <p className="font-medium">{t(title)}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{t(description)}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
