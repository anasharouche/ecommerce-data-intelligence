import { useQuery } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { isApiClientError } from '@/api/client/errors'
import { livenessQueryOptions, readinessQueryOptions } from '@/api/query-options'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import {
  HealthStatusCard,
  type HealthTone,
} from '@/features/system-status/HealthStatusCard'

interface FailurePresentation {
  detail: string
  status: string
  tone: HealthTone
}

function useDocumentVisibility(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden')

  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  return visible
}

function useAttemptTime(isFetching: boolean): number | null {
  const [attemptedAt, setAttemptedAt] = useState<number | null>(null)
  const wasFetching = useRef(false)

  useEffect(() => {
    if (isFetching && !wasFetching.current) setAttemptedAt(Date.now())
    wasFetching.current = isFetching
  }, [isFetching])

  return attemptedAt
}

function failurePresentation(
  error: unknown,
  resource: 'api' | 'database',
): FailurePresentation {
  const unknownStatus =
    resource === 'api' ? 'API status unknown' : 'Database status unknown'
  if (!isApiClientError(error)) {
    return {
      detail:
        'The latest check failed unexpectedly. No current status can be established.',
      status: unknownStatus,
      tone: 'error',
    }
  }

  switch (error.kind) {
    case 'network':
      return {
        detail:
          resource === 'api'
            ? 'The local API could not be reached.'
            : 'Readiness could not be verified because the API could not be reached.',
        status: resource === 'api' ? 'API unreachable' : 'Database status unknown',
        tone: 'error',
      }
    case 'timeout':
      return {
        detail: 'The latest health check exceeded its five-second client timeout.',
        status: 'Request timed out',
        tone: 'error',
      }
    case 'contract':
      return {
        detail: 'The response did not match the approved Health API contract.',
        status: 'Contract validation failed',
        tone: 'error',
      }
    case 'cancelled':
      return {
        detail: 'The latest health check was cancelled before completion.',
        status: 'Check cancelled',
        tone: 'unknown',
      }
    default:
      return {
        detail: 'The API returned an unexpected response for the latest health check.',
        status: 'Unexpected HTTP failure',
        tone: 'error',
      }
  }
}

export function SystemStatusPage() {
  const visible = useDocumentVisibility()
  const queryPolicy = { enabled: visible, polling: visible }
  const liveness = useQuery(livenessQueryOptions(queryPolicy))
  const readiness = useQuery(readinessQueryOptions(queryPolicy))
  const livenessAttemptedAt = useAttemptTime(liveness.isFetching)
  const readinessAttemptedAt = useAttemptTime(readiness.isFetching)
  const refreshing = liveness.isFetching || readiness.isFetching

  const refresh = useCallback(async () => {
    if (refreshing) return
    await Promise.allSettled([
      liveness.refetch({ cancelRefetch: false }),
      readiness.refetch({ cancelRefetch: false }),
    ])
  }, [liveness, readiness, refreshing])

  const livenessFailure = liveness.error
    ? failurePresentation(liveness.error, 'api')
    : null
  const readinessFailure = readiness.error
    ? failurePresentation(readiness.error, 'database')
    : null
  const readinessAvailable = readiness.data?.data.status === 'ready'
  const readinessUnavailable = readiness.data?.data.status === 'not_ready'

  return (
    <section aria-labelledby="system-status-title">
      <div id="system-status-title">
        <PageHeader
          title="System Status"
          subtitle="Monitor local API availability and database readiness."
          scope="Current local API status"
        />
      </div>

      <div className="mb-5 flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-[var(--shadow-sm)] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium text-foreground">Local health checks</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Results are observed by this browser and are not backend uptime telemetry.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void refresh()}
          disabled={refreshing || !visible}
          aria-label="Refresh system status"
        >
          <RefreshCw
            aria-hidden="true"
            className={refreshing ? 'animate-spin motion-reduce:animate-none' : ''}
          />
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <HealthStatusCard
          title="API Liveness"
          description="Confirms that the local FastAPI process can respond."
          variant="api"
          testId="liveness-card"
          status={
            livenessFailure
              ? livenessFailure.status
              : liveness.isPending
                ? 'Checking API'
                : 'Operational'
          }
          tone={
            livenessFailure
              ? livenessFailure.tone
              : liveness.isPending
                ? 'loading'
                : 'success'
          }
          detail={
            livenessFailure?.detail ??
            (liveness.isPending
              ? 'Waiting for the first liveness response.'
              : 'The local API responded to the latest liveness check.')
          }
          isRefreshing={liveness.isFetching && liveness.data !== undefined}
          stale={liveness.error !== null && liveness.data !== undefined}
          lastAttemptedAt={livenessAttemptedAt}
          lastSuccessfulAt={liveness.dataUpdatedAt || null}
          lastVerifiedLabel={liveness.data ? 'Operational' : undefined}
          service={liveness.data?.data.service}
          version={liveness.data?.data.version}
          requestId={liveness.data?.transport.requestId}
        />

        <HealthStatusCard
          title="PostgreSQL Readiness"
          description="Confirms whether the API can currently access PostgreSQL."
          variant="database"
          testId="readiness-card"
          status={
            readinessFailure
              ? readinessFailure.status
              : readiness.isPending
                ? 'Checking database'
                : readinessAvailable
                  ? 'Available'
                  : 'Unavailable'
          }
          tone={
            readinessFailure
              ? readinessFailure.tone
              : readiness.isPending
                ? 'loading'
                : readinessAvailable
                  ? 'success'
                  : 'warning'
          }
          detail={
            readinessFailure?.detail ??
            (readiness.isPending
              ? 'Waiting for the first readiness response.'
              : readinessAvailable
                ? 'PostgreSQL was available to the API during the latest readiness check.'
                : 'The API explicitly reported PostgreSQL as unavailable.')
          }
          isRefreshing={readiness.isFetching && readiness.data !== undefined}
          stale={readiness.error !== null && readiness.data !== undefined}
          lastAttemptedAt={readinessAttemptedAt}
          lastSuccessfulAt={readiness.dataUpdatedAt || null}
          lastVerifiedLabel={
            readiness.data
              ? readinessAvailable
                ? 'Available'
                : readinessUnavailable
                  ? 'Unavailable'
                  : undefined
              : undefined
          }
          requestId={readiness.data?.transport.requestId}
        />
      </div>

      <p className="mt-5 text-xs leading-5 text-muted-foreground">
        Checks run every 30 seconds only while this page is visible. A network failure
        leaves database readiness unknown; it does not prove that PostgreSQL is down.
      </p>
    </section>
  )
}
