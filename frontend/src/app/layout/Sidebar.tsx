import { NavLink, useLocation } from 'react-router'

import { navigationItems } from '@/app/navigation'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

interface SidebarProps {
  collapsed?: boolean
  mobile?: boolean
  onNavigate?: () => void
}

export function Sidebar({
  collapsed = false,
  mobile = false,
  onNavigate,
}: SidebarProps) {
  const { pathname } = useLocation()

  return (
    <div className="flex h-full w-full flex-col bg-card text-card-foreground">
      <div
        className={`flex border-b px-3 ${
          mobile ? 'min-h-14 py-3 pr-12' : 'h-14 items-center'
        }`}
      >
        <div
          className={`flex min-w-0 font-bold tracking-[0.08em] ${
            mobile ? 'flex-col items-start gap-4' : 'items-center gap-3'
          }`}
          role="img"
          aria-label="E-Commerce Data Intelligence"
        >
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-sm text-primary-foreground"
          >
            EDI
          </span>
          {mobile ? (
            <span
              className="brand-long sidebar-label flex flex-col text-xs leading-tight"
              data-testid="mobile-brand"
            >
              <span>ECOM DATA</span>
              <span>INTELLIGENCE</span>
            </span>
          ) : (
            <span className="brand-long sidebar-label truncate text-xs">
              ECOM DATA INTELLIGENCE
            </span>
          )}
        </div>
      </div>

      <nav
        aria-label="Primary navigation"
        className="flex-1 space-y-1 overflow-y-auto p-3"
      >
        {navigationItems.map(({ label, path, icon: Icon }) => {
          const isActive = pathname === path
          const link = (
            <NavLink
              key={path}
              to={path}
              onClick={onNavigate}
              aria-current={isActive ? 'page' : undefined}
              aria-label={label}
              className={[
                'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              ].join(' ')}
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span className="sidebar-label truncate">{label}</span>
            </NavLink>
          )

          if (collapsed && !mobile) {
            return (
              <Tooltip key={path}>
                <TooltipTrigger asChild>{link}</TooltipTrigger>
                <TooltipContent side="right">{label}</TooltipContent>
              </Tooltip>
            )
          }

          return link
        })}
      </nav>

      <div className="border-t p-3 text-xs leading-5 text-muted-foreground">
        <p className="sidebar-label">Frontend foundation</p>
        <p className="sidebar-label">Data integration pending</p>
      </div>
    </div>
  )
}
