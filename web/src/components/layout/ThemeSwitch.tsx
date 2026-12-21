import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { Switch } from '@/components/ui/switch'
import { t } from '@/i18n'

export function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  return (
    <div className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm">
      <span className="flex items-center gap-2 text-muted-foreground">
        {dark ? <Moon className="size-4" /> : <Sun className="size-4" />}
        {dark ? t('Dark theme') : t('Light theme')}
      </span>
      <Switch
        checked={dark}
        onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
        aria-label={t('Toggle dark theme')}
      />
    </div>
  )
}
