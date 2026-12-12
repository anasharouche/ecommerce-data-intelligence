import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { appRoutes } from '@/app/router'
import { ThemeProvider } from '@/app/theme/ThemeProvider'
import { TooltipProvider } from '@/components/ui/tooltip'

export function renderApp(initialEntries: string[] = ['/overview']) {
  const router = createMemoryRouter(appRoutes, { initialEntries })
  const result = render(
    <ThemeProvider>
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
    </ThemeProvider>,
  )
  return { ...result, router }
}
