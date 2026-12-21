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
import { reportError } from '@/lib/errors'
import { validatePhone } from '@/lib/phone'
import { createLead } from '@/services/leads.service'
import { t } from '@/i18n'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (leadId: string) => void
}

type Errors = Partial<Record<'name' | 'phone' | 'description' | 'value', string>>

export function NewLeadDialog({ open, onOpenChange, onCreated }: Props) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [description, setDescription] = useState('')
  const [value, setValue] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)

  function reset() {
    setName('')
    setPhone('')
    setDescription('')
    setValue('')
    setNotes('')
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
    if (!description.trim()) next.description = t('Describe what the customer needs.')
    const amount = value.trim() === '' ? null : Number(value)
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      next.value = t('Enter a positive number or leave it empty.')
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSubmitting(true)
    let result
    try {
      result = await createLead({ name, phone, description, value: amount, notes })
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
    toast.success(t('Lead created. A chat was opened for the AI assistant.'))
    handleOpenChange(false)
    onCreated(result.leadId)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{t('New lead')}</DialogTitle>
            <DialogDescription>
              {t('The lead starts in')} <strong>{t('New Lead')}</strong>.{' '}
              {t('A customer record and a chat for the AI assistant are created automatically.')}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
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
                placeholder="+61 412 345 678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-invalid={errors.phone ? true : undefined}
              />
              {errors.phone && <p role="alert" className="text-sm text-destructive">{errors.phone}</p>}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
            <div className="space-y-1.5">
              <Label htmlFor="nl-desc">{t('What does the customer need?')} *</Label>
              <Input
                id="nl-desc"
                placeholder={t('e.g. 3 windows for a private house')}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                aria-invalid={errors.description ? true : undefined}
              />
              {errors.description && (
                <p role="alert" className="text-sm text-destructive">{errors.description}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nl-value">{t('Value (USD)')}</Label>
              <Input
                id="nl-value"
                type="number"
                min={0}
                inputMode="decimal"
                placeholder={t('Optional')}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                aria-invalid={errors.value ? true : undefined}
              />
              {errors.value && <p role="alert" className="text-sm text-destructive">{errors.value}</p>}
            </div>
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
