import type { ReactNode } from 'react'

import { ScopeLabel } from '@/components/ScopeLabel'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton'
import { ErrorState } from '@/components/feedback/ErrorState'

interface KpiCardProps {
  label: string
  value: string | null
  scope: string
  description?: string
  icon?: ReactNode
  unit?: string
  loading?: boolean
  compactDisplay?: string
  error?: unknown
  stale?: boolean
  onRetry?: () => void
}

export function KpiCard({
  label,
  value,
  scope,
  description,
  icon,
  unit,
  loading = false,
  compactDisplay,
  error,
  stale = false,
  onRetry,
}: KpiCardProps) {
  const exactValue = value ?? 'Not available'
  const displayedValue = value === null ? 'Not available' : (compactDisplay ?? value)

  return (
    <Card aria-label={label}>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <ScopeLabel>{scope}</ScopeLabel>
            <CardTitle>
              <h2>{label}</h2>
            </CardTitle>
          </div>
          {icon ? <span className="text-primary">{icon}</span> : null}
        </div>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        {error && !stale ? (
          <ErrorState error={error} onRetry={onRetry} />
        ) : loading ? (
          <LoadingSkeleton label={`Loading ${label}`} lines={1} />
        ) : (
          <>
            {error ? <ErrorState error={error} onRetry={onRetry} stale /> : null}
            <p
              className="text-2xl font-semibold tracking-tight break-words tabular-nums"
              title={compactDisplay && value !== null ? exactValue : undefined}
            >
              {displayedValue}
              {unit ? (
                <span className="ml-1 text-sm font-medium text-muted-foreground">
                  {unit}
                </span>
              ) : null}
              {compactDisplay && value !== null ? (
                <span className="sr-only"> Exact value: {exactValue}</span>
              ) : null}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}
