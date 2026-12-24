import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { t } from '@/i18n'
import { reportError } from '@/lib/errors'
import { validatePhone } from '@/lib/phone'
import { createLead } from '@/services/leads.service'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (leadId: string) => void
}

type Errors = Partial<Record<'name' | 'phone', string>>

const PHONE_START = '+7 '

export function NewLeadDialog({ open, onOpenChange, onCreated }: Props) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState(PHONE_START)
  const [notes, setNotes] = useState('')
  const [aiStarts, setAiStarts] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)

  function reset() {
    setName('')
    setPhone(PHONE_START)
    setNotes('')
    setAiStarts(false)
    setErrors({})
  }

  function handleOpenChange(next: boolean) {
    if (!next) reset()
    onOpenChange(next)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const next: Errors = {}
    if (!name.trim()) next.name = t('Customer name is required.')
    const phoneError = validatePhone(phone)
    if (phoneError) next.phone = phoneError
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSubmitting(true)
    let result
    try {
      result = await createLead({ name, phone, notes, aiStarts })
    } catch (err) {
      reportError(err)
      return
    } finally {
      setSubmitting(false)
    }
    if (!result.ok) {
      setErrors({ phone: t(result.error) })
      return
    }
    toast.success(aiStarts ? t('Lead created. The AI is writing the first message.') : t('Lead created. The chat is waiting for you.'))
    handleOpenChange(false)
    onCreated(result.leadId)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{t('New lead')}</DialogTitle>
            <DialogDescription>
              {t('The lead starts in')} <strong>{t('New Lead')}</strong>.{' '}
              {t('A customer record and a chat for the AI assistant are created automatically.')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="nl-name">{t('Customer name')} *</Label>
            <Input
              id="nl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={errors.name ? true : undefined}
            />
            {errors.name && <p role="alert" className="text-sm text-destructive">{errors.name}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nl-phone">{t('Phone number')} *</Label>
            <Input
              id="nl-phone"
              type="tel"
              inputMode="tel"
              placeholder="+7 (XXX) XXX XX-XX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={errors.phone ? true : undefined}
            />
            {errors.phone && <p role="alert" className="text-sm text-destructive">{errors.phone}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nl-notes">{t('Previous communication')}</Label>
            <Textarea
              id="nl-notes"
              rows={4}
              placeholder={t('e.g. Spoke by phone on Monday. Wants two standard windows and one custom-sized window. The manager promised an estimate.')}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t('Internal note for the AI assistant. It is never sent to the customer.')}
            </p>
          </div>

          <div className="rounded-lg border p-3">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={aiStarts}
                onChange={(e) => setAiStarts(e.target.checked)}
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">{t('The AI leads the conversation itself')}</span>
                <span className="block text-xs text-muted-foreground">
                  {t('The AI writes the first message right away and keeps answering. Off: you write to the customer yourself.')}
                </span>
              </span>
            </label>
            {aiStarts && (
              <p className="mt-2 text-xs text-muted-foreground">
                {t('Best for customers who expect your message: new numbers may be reported as spam.')}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" disabled={submitting}>
              {t('Create lead')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
