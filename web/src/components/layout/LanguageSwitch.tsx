import { Languages } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t, useLang, type Lang } from '@/i18n'

const OPTIONS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'EN' },
  { id: 'ru', label: 'RU' },
]

/** EN / RU toggle. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { lang, setLang } = useLang()
  return (
    <div className={cn('flex items-center gap-2 text-sm', className)}>
      <Languages className="size-4 text-muted-foreground" aria-hidden />
      <div role="group" aria-label={t('Language')} className="flex rounded-lg border p-0.5">
        {OPTIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={lang === o.id}
            onClick={() => setLang(o.id)}
            className={cn(
              'rounded-md px-2 py-0.5 text-xs font-semibold transition-colors',
              lang === o.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
