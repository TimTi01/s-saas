import { PageHeader } from '@/components/PageHeader'
import { WhatsappCard } from './WhatsappCard'

/**
 * The company's own settings: the WhatsApp number. What the AI knows about the company
 * is written by the service administrators, so there is nothing else to edit here.
 */
export function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Connect the WhatsApp number your customers write to. The AI assistant and your managers answer from it."
      />
      <WhatsappCard />
    </div>
  )
}
