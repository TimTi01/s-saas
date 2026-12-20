import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { SimpleSelect } from '@/components/SimpleSelect'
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
import { CHANNELS } from '@/data/constants'
import type { Channel, ID } from '@/data/types'
import { reportError } from '@/lib/errors'
import { validatePhone } from '@/lib/phone'
import { createConversation } from '@/services/conversations.service'

const CHANNEL_OPTIONS = CHANNELS.map((c) => ({ value: c.id, label: c.label }))

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function NewConversationDialog({ open, onOpenChange }: Props) {
  const navigate = useNavigate()
  const [phone, setPhone] = useState('')
  const [channel, setChannel] = useState<Channel>('whatsapp')
  const [name, setName] = useState('')
  const [context, setContext] = useState('')
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [existingId, setExistingId] = useState<ID | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function reset() {
    setPhone('')
    setName('')
    setContext('')
    setChannel('whatsapp')
    setPhoneError(null)
    setExistingId(null)
  }

  function handleOpenChange(next: boolean) {
    if (!next) reset()
    onOpenChange(next)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const error = validatePhone(phone)
    if (error) {
      setPhoneError(error)
      return
    }
    setSubmitting(true)
    let result
    try {
      result = await createConversation({ phone, channel, name, context })
    } catch (err) {
      reportError(err)
      return
    } finally {
      setSubmitting(false)
    }
    if (!result.ok) {
      setPhoneError(result.error)
      setExistingId(result.existingConversationId ?? null)
      return
    }
    toast.success(result.customerReused ? 'Conversation created for an existing customer.' : 'Conversation created.')
    handleOpenChange(false)
    navigate(`/conversations/${result.conversationId}`)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>New conversation</DialogTitle>
            <DialogDescription>
              Add a customer and give the AI assistant the background it needs. No message is sent
              to the customer automatically.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="nc-phone">Phone number *</Label>
            <Input
              id="nc-phone"
              type="tel"
              inputMode="tel"
              placeholder="+61 412 345 678"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value)
                setPhoneError(null)
                setExistingId(null)
              }}
              aria-invalid={phoneError ? true : undefined}
            />
            {phoneError && (
              <p role="alert" className="text-sm text-destructive">
                {phoneError}{' '}
                {existingId && (
                  <button
                    type="button"
                    className="font-medium underline underline-offset-2"
                    onClick={() => {
                      handleOpenChange(false)
                      navigate(`/conversations/${existingId}`)
                    }}
                  >
                    Open it
                  </button>
                )}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Messaging channel *</Label>
            <SimpleSelect
              value={channel}
              onValueChange={setChannel}
              options={CHANNEL_OPTIONS}
              className="w-full"
              aria-label="Messaging channel"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nc-name">Customer name</Label>
            <Input
              id="nc-name"
              placeholder="Optional"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nc-context">Initial context</Label>
            <Textarea
              id="nc-context"
              rows={5}
              placeholder="e.g. The customer previously contacted the sales manager by phone. They are interested in installing windows in a private house…"
              value={context}
              onChange={(e) => setContext(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Internal note for the AI assistant. It is never sent to the customer.
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              Create conversation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
