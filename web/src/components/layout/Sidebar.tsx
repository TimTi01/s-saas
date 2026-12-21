import {
  Building2,
  ChartColumn,
  Columns3,
  LogOut,
  MailPlus,
  Wallet,
  MessageSquare,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Users,
} from 'lucide-react'
import { NavLink, useNavigate } from 'react-router'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { APP_NAME } from '@/config'
import { useRequiredTenant } from '@/hooks/useTenant'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'
import { logout } from '@/services/auth.service'
import { NotificationBell } from './NotificationBell'
import { ThemeSwitch } from './ThemeSwitch'

const NAV = [
  { to: '/conversations', label: 'Conversations', icon: MessageSquare },
  { to: '/pipeline', label: 'Sales Pipeline', icon: Columns3 },
  { to: '/analytics', label: 'Analytics', icon: ChartColumn },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const ADMIN_NAV = [
  { to: '/admin', label: 'Clients', icon: Building2, end: true },
  { to: '/admin/costs', label: 'AI costs', icon: Wallet, end: false },
  { to: '/admin/invites', label: 'Invitations', icon: MailPlus, end: false },
  { to: '/admin/settings', label: 'Service settings', icon: SlidersHorizontal, end: false },
]

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, company, settings } = useRequiredTenant()
  const navigate = useNavigate()

  async function handleLogout() {
    onNavigate?.()
    await logout()
    navigate('/login', { replace: true })
  }

  const navLink = (to: string, label: string, Icon: typeof Users, end: boolean) => (
    <NavLink
      key={to}
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
          isActive
            ? 'bg-sidebar-primary/10 text-sidebar-primary dark:bg-sidebar-accent dark:text-sidebar-foreground'
            : 'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground',
        )
      }
    >
      <Icon className="size-4" />
      {label}
    </NavLink>
  )

  return (
    <div className="flex h-full flex-col gap-4 bg-sidebar p-3 text-sidebar-foreground">
      <div className="flex items-center gap-2.5 px-2 pt-1">
        <div className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Sparkles className="size-4" />
        </div>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold">{APP_NAME}</p>
          <p className="truncate text-xs text-muted-foreground">{settings.companyName || company.name}</p>
        </div>
        <div className="ml-auto hidden md:block">
          <NotificationBell onNavigate={onNavigate} />
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
        {user.role === 'admin' && (
          <>
            <p className="px-2.5 pt-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Administration</p>
            {ADMIN_NAV.map((item) => navLink(item.to, item.label, item.icon, item.end))}
            <p className="px-2.5 pt-3 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">My company</p>
          </>
        )}
        {NAV.map(({ to, label, icon }) => navLink(to, label, icon, false))}
      </nav>

      <div className="flex flex-col gap-2 border-t pt-3">
        <ThemeSwitch />
        <div className="flex items-center gap-2.5 px-2">
          <Avatar>
            <AvatarFallback>{initials(user.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={() => void handleLogout()} aria-label="Log out" title="Log out">
            <LogOut />
          </Button>
        </div>
      </div>
    </div>
  )
}
