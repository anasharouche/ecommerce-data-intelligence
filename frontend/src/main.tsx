import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from '@/app/App'
import { ThemeProvider } from '@/app/theme/ThemeProvider'
import { RootErrorBoundary } from '@/components/RootErrorBoundary'
import { TooltipProvider } from '@/components/ui/tooltip'

import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <ThemeProvider>
        <TooltipProvider>
          <App />
        </TooltipProvider>
      </ThemeProvider>
    </RootErrorBoundary>
  </StrictMode>,
)
