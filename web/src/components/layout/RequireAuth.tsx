import { Loader2 } from 'lucide-react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { retryLoading, useStore } from '@/data/store'
import { t } from '@/i18n'

/** Only signed-in users may see the app. Everyone else goes to /login. */
export function RequireAuth() {
  const { phase, failure } = useStore()
  const location = useLocation()

  if (phase === 'loading') {
    return (
      <div className="grid min-h-svh place-items-center text-muted-foreground">
        <Loader2 className="size-6 animate-spin" aria-label={t('Loading')} />
      </div>
    )
  }
  if (phase === 'failed') {
    return (
      <div className="grid min-h-svh place-items-center p-6">
        <div className="max-w-sm space-y-3 text-center">
          <p className="font-medium">{t('Could not load your data')}</p>
          <p className="text-sm text-muted-foreground">{failure}</p>
          <Button onClick={retryLoading}>{t('Try again')}</Button>
        </div>
      </div>
    )
  }
  if (phase === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}
