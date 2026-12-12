import { AlertTriangle } from 'lucide-react'
import { Link, isRouteErrorResponse, useRouteError } from 'react-router'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

export function RouteErrorPage() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `The route returned an error (${error.status}).`
    : 'The route could not be displayed.'

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <Alert variant="destructive" className="max-w-lg">
        <AlertTriangle aria-hidden="true" />
        <AlertTitle>Navigation error</AlertTitle>
        <AlertDescription className="mt-3">
          {message} No application data was changed.
          <Button asChild className="mt-4 w-fit">
            <Link to="/overview">Return to overview</Link>
          </Button>
        </AlertDescription>
      </Alert>
    </main>
  )
}
