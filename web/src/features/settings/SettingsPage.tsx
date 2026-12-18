import { Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { resetDemoData } from '@/data/store'
import type { CompanySettings } from '@/data/types'
import { useRequiredTenant } from '@/hooks/useTenant'
import { uid } from '@/services/session'
import { saveSettings } from '@/services/settings.service'

type TextKey = Exclude<keyof CompanySettings, 'faq'>

export function SettingsPage() {
  const { settings } = useRequiredTenant()
  const [draft, setDraft] = useState<CompanySettings>(settings)

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(settings), [draft, settings])

  function set(key: TextKey, value: string) {
    setDraft((d) => ({ ...d, [key]: value }))
  }

  function text(key: TextKey, label: string, hint: string, rows?: number, placeholder?: string): ReactNode {
    const id = `set-${key}`
    return (
      <div className="space-y-1.5">
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>
        {rows ? (
          <Textarea
            id={id}
            aria-describedby={`${id}-hint`}
            rows={rows}
            placeholder={placeholder}
            value={draft[key]}
            onChange={(e) => set(key, e.target.value)}
          />
        ) : (
          <Input
            id={id}
            aria-describedby={`${id}-hint`}
            placeholder={placeholder}
            value={draft[key]}
            onChange={(e) => set(key, e.target.value)}
          />
        )}
      </div>
    )
  }

  function save() {
    saveSettings({
      ...draft,
      faq: draft.faq.filter((f) => f.question.trim() || f.answer.trim()),
    })
    toast.success('Settings saved. The AI assistant will use them in new replies.')
  }

  function updateFaq(id: string, patch: Partial<{ question: string; answer: string }>) {
    setDraft((d) => ({ ...d, faq: d.faq.map((f) => (f.id === id ? { ...f, ...patch } : f)) }))
  }

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title="Settings"
        description="This information is what the AI assistant uses to answer your customers. The more precise it is, the better the answers."
      />

      <Section title="Company information" description="Who you are and how customers can reach you.">
        {text('companyName', 'Company name', 'The name the assistant uses when introducing the company.')}
        {text('businessDescription', 'What the company does', 'One or two sentences about your business.', 3)}
        {text('workingHours', 'Working hours', 'When customers can expect a reply from a person.', undefined, 'Mon-Fri 09:00-18:00')}
        {text('contactDetails', 'Contact details', 'Email, phone and address the assistant may share.')}
      </Section>

      <Section title="Products and services" description="What you sell. List the main items and any options.">
        {text('productsAndServices', 'Products and services', 'Be specific: types, materials, sizes, what is not offered.', 5)}
      </Section>

      <Section title="Pricing and commercial terms" description="How the assistant should talk about money.">
        {text('pricingTerms', 'Prices and what affects them', 'Typical prices or starting prices, and what needs a manual calculation.', 4)}
        {text('paymentTerms', 'Payment terms', 'Deposit, payment methods and when the balance is due.', 3)}
      </Section>

      <Section title="Delivery and installation" description="Timing and how work is carried out.">
        {text('deliveryAndInstallation', 'Delivery and installation', 'Lead times, installation duration, areas you serve.', 4)}
      </Section>

      <Section title="Warranty conditions" description="What is guaranteed and for how long.">
        {text('warrantyConditions', 'Warranty', 'Warranty periods and what they cover or exclude.', 3)}
      </Section>

      <Section
        title="Frequently asked questions"
        description="Questions customers often ask, with the exact answer you want given."
      >
        {draft.faq.length === 0 && (
          <p className="text-sm text-muted-foreground">No questions added yet.</p>
        )}
        {draft.faq.map((f, i) => (
          <div key={f.id} className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <Label htmlFor={`faq-q-${f.id}`}>Question {i + 1}</Label>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove question ${i + 1}`}
                onClick={() => setDraft((d) => ({ ...d, faq: d.faq.filter((x) => x.id !== f.id) }))}
              >
                <Trash2 />
              </Button>
            </div>
            <Input
              id={`faq-q-${f.id}`}
              value={f.question}
              onChange={(e) => updateFaq(f.id, { question: e.target.value })}
            />
            <Textarea
              rows={2}
              aria-label={`Answer ${i + 1}`}
              placeholder="Answer"
              value={f.answer}
              onChange={(e) => updateFaq(f.id, { answer: e.target.value })}
            />
          </div>
        ))}
        <Button
          variant="outline"
          onClick={() =>
            setDraft((d) => ({ ...d, faq: [...d.faq, { id: uid('faq'), question: '', answer: '' }] }))
          }
        >
          <Plus data-icon="inline-start" />
          Add question
        </Button>
      </Section>

      <Section
        title="Restrictions and special conditions"
        description="Rules the assistant must never break."
      >
        {text('restrictions', 'What the assistant must not do', 'e.g. never promise exact prices or dates, always hand over discount requests to a manager.', 4)}
      </Section>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Demo data</CardTitle>
          <CardDescription>
            This preview stores everything in your browser. Reset it to the original sample data for
            both demo companies.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="destructive"
            onClick={() => {
              if (window.confirm('Reset all demo data? Your changes will be lost.')) {
                resetDemoData()
                setDraft(settings)
                toast.success('Demo data was reset.')
              }
            }}
          >
            Reset demo data
          </Button>
        </CardContent>
      </Card>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 p-3 backdrop-blur md:left-64">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-1 sm:px-5 lg:px-5">
            <p className="text-sm text-muted-foreground">You have unsaved changes.</p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setDraft(settings)}>
                Discard
              </Button>
              <Button onClick={save}>Save changes</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  )
}
