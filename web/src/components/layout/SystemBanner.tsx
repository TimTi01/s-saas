import { TriangleAlert } from 'lucide-react'
import { useStore } from '@/data/store'
import { useSystemStatus } from '@/services/system.service'
import { t } from '@/i18n'

/** Warns when something outside the page is not working: server, WhatsApp or the AI. */
export function SystemBanner() {
  const { offline, snapshot } = useStore()
  // Administrators work from the admin area; their own service company has no WhatsApp of its own.
  const isAdmin = snapshot?.user.role === 'admin'
  const system = useSystemStatus()

  const warnings: string[] = []
  if (offline) warnings.push(t('Connection to the server was lost. Trying again…'))
  if (system) {
    const wa = system.whatsapp
    if (wa.error) {
      warnings.push(t('The WhatsApp service (WAHA) cannot be reached. Messages cannot be sent or received.'))
    } else if (wa.status !== 'WORKING' && !isAdmin) {
      warnings.push(
        t('WhatsApp is not connected, so messages cannot be sent or received. Open Settings → WhatsApp and scan the QR code.'),
      )
    }
    if (!system.ai.enabled) {
      warnings.push(t('AI replies are off: no DeepSeek key is set. Every new chat goes to a manager.'))
    }
    if (!system.webhookSecretConfigured) {
      warnings.push(t('Incoming WhatsApp messages are blocked: the webhook secret is not set.'))
    }
  }
  if (warnings.length === 0) return null

  return (
    <div className="space-y-2 pb-4" role="status">
      {warnings.map((w) => (
        <div
          key={w}
          className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          {w}
        </div>
      ))}
    </div>
  )
}
