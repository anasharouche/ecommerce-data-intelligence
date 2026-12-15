import { AlertTriangle, RefreshCw } from 'lucide-react'

import { isApiClientError } from '@/api/client/errors'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

import { RequestIdDetails } from './RequestIdDetails'

interface ErrorStateProps {
  error: unknown
  onRetry?: (() => void) | undefined
  stale?: boolean
  tone?: 'neutral' | 'destructive'
}

const messages = {
  parameter: 'The selected parameters are not valid.',
  network: 'The local API could not be reached.',
  timeout: 'The request exceeded the client timeout.',
  http: 'The API could not complete this request.',
  contract: 'The response did not match the approved API contract.',
  'invalid-response': 'The API returned an unreadable response.',
} as const

export function ErrorState({
  error,
  onRetry,
  stale = false,
  tone = 'destructive',
}: ErrorStateProps) {
  if (isApiClientError(error) && error.kind === 'cancelled') return null

  const clientError = isApiClientError(error) ? error : null
  const description = clientError
    ? (messages[clientError.kind as keyof typeof messages] ??
      'An unexpected request error occurred.')
    : 'An unexpected application error occurred.'
  const requestId = clientError?.requestId ?? clientError?.headerRequestId

  return (
    <Alert variant={tone === 'neutral' ? 'default' : 'destructive'} className="gap-2">
      <AlertTriangle aria-hidden="true" />
      <AlertTitle>{stale ? 'Refresh failed' : 'Data unavailable'}</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>
          {description}
          {stale ? ' Previously loaded data is still displayed.' : ''}
        </p>
        <RequestIdDetails requestId={requestId} />
        {onRetry ? (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw aria-hidden="true" />
            Retry
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
