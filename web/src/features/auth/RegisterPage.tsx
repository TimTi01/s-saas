import { Loader2, Sparkles } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { api, ApiError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LanguageSwitch } from '@/components/layout/LanguageSwitch'
import { APP_NAME } from '@/config'
import { refresh, useStore } from '@/data/store'
import { errorMessage } from '@/lib/errors'
import { t } from '@/i18n'

type Check = { state: 'checking' } | { state: 'ok' } | { state: 'bad'; reason: string }

/** Sign-up through the link an administrator sent. Without a valid link there is nothing to see here. */
export function RegisterPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const { phase } = useStore()
  const navigate = useNavigate()
  const [check, setCheck] = useState<Check>({ state: 'checking' })
  const [form, setForm] = useState({ companyName: '', name: '', email: '', username: '', password: '' })
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!token) {
      setCheck({ state: 'bad', reason: t('This page needs an invitation link.') })
      return
    }
    api<{ valid: boolean; reason?: string }>('GET', `/auth/invite/${encodeURIComponent(token)}`)
      .then((r) => setCheck(r.valid ? { state: 'ok' } : { state: 'bad', reason: t(r.reason ?? 'This invitation link is not valid.') }))
      .catch((err) => setCheck({ state: 'bad', reason: errorMessage(err) }))
  }, [token])

  if (phase === 'ready' && check.state !== 'ok') return <Navigate to="/" replace />

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    setError(null)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await api('POST', '/auth/register', { token, ...form })
      await refresh(true)
      navigate('/settings', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? t(err.message) : t('Could not create the account. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const field = (id: keyof typeof form, label: string, type = 'text', autoComplete?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`reg-${id}`}>{t(label)}</Label>
      <Input id={`reg-${id}`} type={type} autoComplete={autoComplete} value={form[id]} onChange={set(id)} />
    </div>
  )

  return (
    <div className="grid min-h-svh place-items-center bg-muted/40 p-4">
      <div className="w-full max-w-sm space-y-4">
        <div className="flex items-center justify-center gap-2.5">
          <div className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Sparkles className="size-5" />
          </div>
          <span className="text-lg font-semibold">{APP_NAME}</span>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>{t('Create your account')}</CardTitle>
            <CardDescription>
              {check.state === 'bad' ? check.reason : t('You were invited. Fill in the details to get started.')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {check.state === 'checking' && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label={t('Checking the link')} />}
            {check.state === 'ok' && (
              <form onSubmit={submit} className="space-y-3" noValidate>
                {field('companyName', 'Company name')}
                {field('name', 'Your name', 'text', 'name')}
                {field('email', 'Email', 'email', 'email')}
                {field('username', 'Username', 'text', 'username')}
                {field('password', 'Password (8+ characters)', 'password', 'new-password')}
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                  {submitting && <Loader2 className="animate-spin" data-icon="inline-start" />}
                  {t('Create account')}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
        <LanguageSwitch className="justify-center" />
      </div>
    </div>
  )
}
