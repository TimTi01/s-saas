import { Eye, EyeOff, Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { APP_NAME } from '@/config'
import { useTenant } from '@/hooks/useTenant'
import { login } from '@/services/auth.service'

const DEMO_ACCOUNTS = [
  { label: 'Brightview Windows', username: 'anna', password: 'demo1234' },
  { label: 'Northside Joinery', username: 'ben', password: 'demo1234' },
]

export function LoginPage() {
  const tenant = useTenant()
  const location = useLocation()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/'
  if (tenant) return <Navigate to={redirectTo} replace />

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const result = login(identifier, password)
    if (!result.ok) setError(result.error)
  }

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
            <CardTitle>Log in</CardTitle>
            <CardDescription>
              Accounts are created by your administrator. There is no public sign-up.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="identifier">Username or email</Label>
                <Input
                  id="identifier"
                  autoComplete="username"
                  autoFocus
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value)
                    setError(null)
                  }}
                  aria-invalid={error ? true : undefined}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="pr-9"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      setError(null)
                    }}
                    aria-invalid={error ? true : undefined}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-0.5 right-0.5"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full" size="lg">
                Log in
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardContent className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">
              Demo accounts (mock data, stored in this browser only)
            </p>
            {DEMO_ACCOUNTS.map((a) => (
              <div key={a.username} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  <span className="font-medium">{a.label}</span>
                  <span className="text-muted-foreground"> · {a.username} / {a.password}</span>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIdentifier(a.username)
                    setPassword(a.password)
                    setError(null)
                  }}
                >
                  Fill in
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
