import { useRef, useState } from 'react'
import { Outlet } from 'react-router'

import { Sidebar } from '@/app/layout/Sidebar'
import { Topbar } from '@/app/layout/Topbar'
import { readLocalPreference, writeLocalPreference } from '@/lib/storage'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

const SIDEBAR_STORAGE_KEY = 'edi-sidebar-collapsed'

function readSidebarPreference(): boolean {
  return readLocalPreference(SIDEBAR_STORAGE_KEY) === 'true'
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(readSidebarPreference)
  const [mobileOpen, setMobileOpen] = useState(false)
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null)

  const handleMobileOpenChange = (open: boolean) => {
    setMobileOpen(open)
    if (!open) {
      window.requestAnimationFrame(() => mobileMenuButtonRef.current?.focus())
    }
  }
  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current
      writeLocalPreference(SIDEBAR_STORAGE_KEY, String(next))
      return next
    })
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <div className="app-grid" data-collapsed={collapsed}>
        <aside
          className="desktop-sidebar sticky top-0 h-screen border-r"
          aria-label="Application sidebar"
          data-testid="desktop-sidebar"
        >
          <Sidebar collapsed={collapsed} />
        </aside>

        <div className="app-main">
          <Topbar
            collapsed={collapsed}
            onToggleCollapsed={toggleCollapsed}
            onOpenMobileMenu={() => setMobileOpen(true)}
            mobileMenuButtonRef={mobileMenuButtonRef}
          />
          <main id="main-content" tabIndex={-1} className="page-container">
            <Outlet />
          </main>
        </div>
      </div>

      <Sheet open={mobileOpen} onOpenChange={handleMobileOpenChange}>
        <SheetContent
          side="left"
          className="w-[min(20rem,88vw)] p-0"
          aria-label="Mobile navigation"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
            <SheetDescription>Navigate between application sections.</SheetDescription>
          </SheetHeader>
          <Sidebar mobile onNavigate={() => handleMobileOpenChange(false)} />
        </SheetContent>
      </Sheet>
    </>
  )
}
