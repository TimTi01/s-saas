import { ArrowLeft, Bot, ChevronDown, Paperclip, Send, UserRound } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { SimpleSelect } from '@/components/SimpleSelect'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { CHANNEL_LABEL, CONVERSATION_STATUSES } from '@/data/constants'
import type { ConversationStatus, Message } from '@/data/types'
import { useRequiredTenant } from '@/hooks/useTenant'
import { reportError, run } from '@/lib/errors'
import { dayKey, formatDate, formatTime, initials } from '@/lib/format'
import { displayPhone } from '@/lib/phone'
import { plural, t, translateStored } from '@/i18n'
import { cn } from '@/lib/utils'
import { SummaryPanel } from './SummaryPanel'
import { useSummary } from './useSummary'
import {
  markRead,
  sendManagerAttachment,
  sendManagerMessage,
  setControl,
  setStatus,
} from '@/services/conversations.service'

const STATUS_OPTIONS = CONVERSATION_STATUSES.map((s) => ({
  value: s.id,
  get label() {
    return s.label
  },
}))

const SENDER_LABEL: Record<Message['sender'], () => string> = {
  customer: () => t('Customer'),
  ai: () => t('AI assistant'),
  manager: () => t('Manager'),
  system: () => t('System'),
}

export function ConversationPage() {
  const { id } = useParams()
  const { conversations, customers, messages, leads } = useRequiredTenant()

  const conversation = conversations.find((c) => c.id === id)
  const customer = customers.find((c) => c.id === conversation?.customerId)
  const thread = useMemo(
    () => messages.filter((m) => m.conversationId === id).sort((a, b) => a.createdAt - b.createdAt),
    [messages, id],
  )
  const relatedLeads = leads.filter((l) => l.customerId === customer?.id)

  const { summary, loading: summaryLoading } = useSummary(id, thread.length >= 2)
  const [draft, setDraft] = useState('')
  const [uploading, setUploading] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (conversation?.unread && id) markRead(id)
  }, [conversation?.unread, id])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
  }, [thread.length, id])

  if (!conversation || !customer || !id) {
    return (
      <EmptyState
        title={t('Conversation not found')}
        description={t('It may have been removed, or it belongs to another company.')}
        action={
          <Button render={<Link to="/conversations" />} variant="outline">
            {t('Back to conversations')}
          </Button>
        }
      />
    )
  }

  const managerInControl = conversation.controlMode === 'manager'
  const displayName = customer.name ?? displayPhone(customer.phone)

  async function send() {
    const text = draft
    if (!text.trim()) return
    setDraft('')
    try {
      await sendManagerMessage(conversation!.id, text)
    } catch (err) {
      setDraft(text)
      reportError(err)
    }
  }

  async function attach(file: File | undefined) {
    if (!file) return
    if (file.size > 16 * 1024 * 1024) {
      reportError(new Error(t('The file is larger than 16 MB.')))
      return
    }
    setUploading(true)
    try {
      // What is typed in the box becomes the caption.
      await sendManagerAttachment(conversation!.id, file, draft.trim())
      setDraft('')
    } catch (err) {
      reportError(err)
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send()
    }
  }

  return (
    <div className="flex h-[calc(100svh-7.5rem)] min-h-[30rem] flex-col overflow-hidden rounded-xl border bg-card md:h-[calc(100svh-5rem)] lg:h-[calc(100svh-4rem)]">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 border-b p-3 sm:px-4">
        <Button
          render={<Link to="/conversations" />}
          variant="ghost"
          size="icon"
          aria-label={t('Back to conversations')}
        >
          <ArrowLeft />
        </Button>
        <Avatar>
          <AvatarFallback>{initials(customer.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 leading-tight">
          <Link to={`/customers/${customer.id}`} className="block truncate font-semibold hover:underline">
            {displayName}
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span>{displayPhone(customer.phone)}</span>
            <Badge variant="outline">{CHANNEL_LABEL[conversation.channel]}</Badge>
            {relatedLeads.length > 0 && (
              <Link to="/pipeline" className="hover:underline">
                {relatedLeads.length} {plural(relatedLeads.length, ['lead', 'leads'], ['лид', 'лида', 'лидов'])}
              </Link>
            )}
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <SimpleSelect<ConversationStatus>
            value={conversation.status}
            onValueChange={(s) => run(setStatus(conversation.id, s))}
            options={STATUS_OPTIONS}
            className="min-w-0 flex-1 sm:w-60 sm:flex-none"
            aria-label={t('Conversation status')}
          />
          <Button
            variant={managerInControl ? 'default' : 'outline'}
            onClick={() => run(setControl(conversation.id, managerInControl ? 'ai' : 'manager'))}
          >
            {managerInControl ? <Bot data-icon="inline-start" /> : <UserRound data-icon="inline-start" />}
            {managerInControl ? t('Hand back to AI') : t('Take over')}
          </Button>
        </div>
      </div>

      {/* Control indicator */}
      <div
        className={cn(
          'flex items-center gap-2 border-b px-4 py-1.5 text-xs font-medium',
          managerInControl
            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            : 'bg-primary/10 text-primary',
        )}
        role="status"
      >
        {managerInControl ? <UserRound className="size-3.5" /> : <Bot className="size-3.5" />}
        {managerInControl
          ? t('Manager is in control. The AI will not reply.')
          : t('AI assistant is in control and replies automatically.')}
      </div>

      {/* Internal context */}
      {conversation.initialContext && (
        <details className="group border-b bg-muted/40 px-4 py-2 text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium select-none">
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
            {t('Internal context for the AI')}
            <span className="text-xs font-normal text-muted-foreground">· {t('not visible to the customer')}</span>
          </summary>
          <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{conversation.initialContext}</p>
        </details>
      )}

      {/* Messages */}
      <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto p-4" aria-label={t('Message history')}>
        {thread.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            {t('No messages yet. The AI assistant will continue from the context above.')}
          </p>
        ) : (
          thread.map((m, i) => {
            const newDay = i === 0 || dayKey(thread[i - 1].createdAt) !== dayKey(m.createdAt)
            return (
              <div key={m.id} className="space-y-3">
                {newDay && (
                  <div className="text-center text-xs text-muted-foreground">{formatDate(m.createdAt)}</div>
                )}
                <MessageBubble message={m} />
              </div>
            )
          })
        )}
      </div>

      <SummaryPanel summary={summary} loading={summaryLoading} />

      {/* Composer */}
      <div className="space-y-2 border-t p-3 sm:px-4">
        {managerInControl ? (
          <div className="flex items-end gap-2">
            <input
              ref={fileInput}
              type="file"
              hidden
              onChange={(e) => void attach(e.target.files?.[0])}
            />
            <Button
              variant="outline"
              size="icon-lg"
              onClick={() => fileInput.current?.click()}
              disabled={uploading}
              aria-label={t('Attach a file')}
              title={t('Attach a photo, video or file (max 16 MB). Text in the box becomes the caption.')}
            >
              <Paperclip />
            </Button>
            <Textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t('Write a message… (Enter to send, Shift+Enter for a new line)')}
              aria-label={t('Message')}
              className="min-h-0 resize-none"
            />
            <Button size="icon-lg" onClick={send} disabled={!draft.trim()} aria-label={t('Send message')}>
              <Send />
            </Button>
          </div>
        ) : (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
            {t('The AI assistant is handling this chat. Press')} <strong>{t('Take over')}</strong>{' '}
            {t('to write to the customer yourself.')}
          </p>
        )}

      </div>
    </div>
  )
}

export function MessageBubble({ message }: { message: Message }) {
  if (message.sender === 'system') {
    return (
      <p className="text-center text-xs text-muted-foreground italic">
        {translateStored(message.body)} · {formatTime(message.createdAt)}
      </p>
    )
  }
  const fromCustomer = message.sender === 'customer'
  return (
    <div className={cn('flex', fromCustomer ? 'justify-start' : 'justify-end')}>
      <div className={cn('max-w-[85%] sm:max-w-[70%]', !fromCustomer && 'text-right')}>
        <p className="mb-0.5 flex items-center gap-1 text-xs text-muted-foreground" style={{ justifyContent: fromCustomer ? 'flex-start' : 'flex-end' }}>
          {message.sender === 'ai' && <Bot className="size-3" />}
          {SENDER_LABEL[message.sender]()}
          {message.followUp ? ` · ${t('follow-up')}` : ''} · {formatTime(message.createdAt)}
        </p>
        <div
          className={cn(
            'rounded-2xl px-3.5 py-2 text-left text-sm whitespace-pre-wrap',
            message.sender === 'customer' && 'rounded-tl-sm bg-muted',
            message.sender === 'ai' && 'rounded-tr-sm bg-primary/10',
            message.sender === 'manager' && 'rounded-tr-sm bg-primary text-primary-foreground',
          )}
        >
          {message.media && <MediaView message={message} />}
          {(!message.media || !/^\[[^\]]+\]$/.test(message.body)) && translateStoredLabel(message.body)}
        </div>
      </div>
    </div>
  )
}

/** Only the bracket labels the server writes for media are translated; customer text stays untouched. */
function translateStoredLabel(body: string): string {
  return /^\[[^\]]+\]$/.test(body) ? translateStored(body) : body
}

function MediaView({ message }: { message: Message }) {
  const media = message.media
  if (!media) return null
  const src = `/api/media/${message.id}`
  if (media.kind === 'image') {
    return (
      <a href={src} target="_blank" rel="noreferrer" className="mb-1 block">
        <img src={src} alt={t('Photo from the customer')} loading="lazy" className="max-h-72 rounded-lg" />
      </a>
    )
  }
  if (media.kind === 'audio') {
    return <audio controls preload="none" src={src} className="mb-1 h-10 max-w-full" />
  }
  if (media.kind === 'video') {
    return <video controls preload="metadata" src={src} className="mb-1 max-h-72 rounded-lg" />
  }
  return (
    <a href={src} className="mb-1 flex items-center gap-1 underline" download={media.filename ?? true}>
      {media.filename ?? t('Download file')}
    </a>
  )
}
