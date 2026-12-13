import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from '@/app/App'
import { ApiQueryProvider } from '@/api/ApiQueryProvider'
import { ThemeProvider } from '@/app/theme/ThemeProvider'
import { RootErrorBoundary } from '@/components/RootErrorBoundary'
import { TooltipProvider } from '@/components/ui/tooltip'

import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <ThemeProvider>
        <ApiQueryProvider>
          <TooltipProvider>
            <App />
          </TooltipProvider>
        </ApiQueryProvider>
      </ThemeProvider>
    </RootErrorBoundary>
  </StrictMode>,
)
