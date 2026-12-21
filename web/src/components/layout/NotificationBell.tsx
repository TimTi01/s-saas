import { Bell, BellRing, MessageSquare, TriangleAlert, UserRound, WifiOff } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { AppNotification } from '@/data/types'
import { useRequiredTenant } from '@/hooks/useTenant'
import { reportError } from '@/lib/errors'
import { t, translateStored } from '@/i18n'
import { formatTime } from '@/lib/format'
import { markAllNotificationsRead, markNotificationRead } from '@/services/notifications.service'

const ICON = {
  new_message: MessageSquare,
  handover: UserRound,
  error: TriangleAlert,
  whatsapp: WifiOff,
} as const

/** The bell: new messages, hand-overs to a manager and problems. Works while the tab is open. */
export function NotificationBell({ onNavigate }: { onNavigate?: () => void }) {
  const { notifications } = useRequiredTenant()
  const navigate = useNavigate()
  const unread = notifications.filter((n) => !n.read).length

  // A short toast for each notification that arrives while the page is open.
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(notifications.map((n) => n.id))
      return
    }
    for (const n of notifications) {
      if (seen.current.has(n.id)) continue
      seen.current.add(n.id)
      if (!n.read) (n.kind === 'error' || n.kind === 'whatsapp' ? toast.warning : toast)(translateStored(n.title), { description: translateStored(n.body) })
    }
  }, [notifications])

  function open(n: AppNotification) {
    markNotificationRead(n.id).catch(reportError)
    if (n.conversationId) {
      onNavigate?.()
      navigate(`/conversations/${n.conversationId}`)
    } else if (n.kind === 'whatsapp') {
      onNavigate?.()
      navigate('/settings')
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" className="relative" aria-label={unread ? t('Notifications, {n} unread', { n: unread }) : t('Notifications')} />
        }
      >
        {unread > 0 ? <BellRing /> : <Bell />}
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-96 w-80 overflow-y-auto">
        <div className="flex items-center justify-between px-1.5 py-1">
          {/* A menu label must sit inside a group, otherwise Base UI throws error #31. */}
          <DropdownMenuGroup>
            <DropdownMenuLabel className="p-0">{t('Notifications')}</DropdownMenuLabel>
          </DropdownMenuGroup>
          {unread > 0 && (
            <Button variant="ghost" size="xs" onClick={() => markAllNotificationsRead().catch(reportError)}>
              {t('Mark all as read')}
            </Button>
          )}
        </div>
        <DropdownMenuSeparator />
        {notifications.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">{t('Nothing yet.')}</p>
        ) : (
          notifications.slice(0, 30).map((n) => {
            const Icon = ICON[n.kind]
            return (
              <DropdownMenuItem key={n.id} onClick={() => open(n)} className="items-start gap-2 whitespace-normal">
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className={n.read ? 'text-sm' : 'text-sm font-semibold'}>{translateStored(n.title)}</span>
                  {n.body && <span className="block truncate text-xs text-muted-foreground">{translateStored(n.body)}</span>}
                  <span className="block text-[11px] text-muted-foreground">{formatTime(n.createdAt)}</span>
                </span>
                {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
              </DropdownMenuItem>
            )
          })
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
