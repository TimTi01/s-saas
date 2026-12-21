import { Menu } from 'lucide-react'
import { useState } from 'react'
import { Outlet } from 'react-router'
import { useStore } from '@/data/store'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { APP_NAME } from '@/config'
import { NotificationBell } from './NotificationBell'
import { SidebarContent } from './Sidebar'
import { SystemBanner } from './SystemBanner'
import { t } from '@/i18n'

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false)
  const isAdmin = useStore().snapshot?.user.role === 'admin'

  return (
    <div className="min-h-svh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r md:block">
        <SidebarContent />
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur md:hidden">
        <Button variant="ghost" size="icon" onClick={() => setMenuOpen(true)} aria-label={t('Open menu')}>
          <Menu />
        </Button>
        <span className="text-sm font-semibold">{APP_NAME}</span>
        {!isAdmin && (
          <div className="ml-auto">
            <NotificationBell />
          </div>
        )}
      </header>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-72 p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">{t('Navigation')}</SheetTitle>
          <SheetDescription className="sr-only">{t('Main navigation menu')}</SheetDescription>
          <SidebarContent onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>

      <main className="md:pl-64">
        <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
          <SystemBanner />
          <Outlet />
        </div>
      </main>
    </div>
  )
}
