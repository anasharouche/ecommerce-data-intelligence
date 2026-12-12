import {
  Component,
  type ErrorInfo,
  type PropsWithChildren,
  type ReactNode,
} from 'react'
import { AlertTriangle } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

interface RootErrorBoundaryState {
  hasError: boolean
}

export class RootErrorBoundary extends Component<
  PropsWithChildren,
  RootErrorBoundaryState
> {
  public override state: RootErrorBoundaryState = { hasError: false }

  public static getDerivedStateFromError(): RootErrorBoundaryState {
    return { hasError: true }
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Frontend rendering error', error, info.componentStack)
  }

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main className="grid min-h-screen place-items-center p-6">
          <Alert variant="destructive" className="max-w-lg">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle>The interface could not be displayed</AlertTitle>
            <AlertDescription className="mt-3">
              No application data was changed. Reload the page to try again.
              <Button className="mt-4 w-fit" onClick={() => window.location.reload()}>
                Reload page
              </Button>
            </AlertDescription>
          </Alert>
        </main>
      )
    }

    return this.props.children
  }
}
