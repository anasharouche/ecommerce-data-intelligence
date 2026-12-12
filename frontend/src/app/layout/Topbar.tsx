import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import type { Ref } from 'react'

import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

interface TopbarProps {
  collapsed: boolean
  onToggleCollapsed: () => void
  onOpenMobileMenu: () => void
  mobileMenuButtonRef: Ref<HTMLButtonElement>
}

export function Topbar({
  collapsed,
  onToggleCollapsed,
  onOpenMobileMenu,
  mobileMenuButtonRef,
}: TopbarProps) {
  const CollapseIcon = collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/95 px-3 backdrop-blur sm:px-4">
      <div className="flex items-center gap-2">
        <Button
          ref={mobileMenuButtonRef}
          variant="ghost"
          size="icon"
          className="mobile-menu-trigger min-h-11 min-w-11"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu aria-hidden="true" />
        </Button>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="desktop-collapse-trigger min-h-11 min-w-11"
              onClick={onToggleCollapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-pressed={collapsed}
            >
              <CollapseIcon aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          </TooltipContent>
        </Tooltip>

        <span className="hidden text-sm font-semibold text-muted-foreground sm:inline">
          Analytics workspace
        </span>
      </div>

      <ThemeToggle />
    </header>
  )
}
