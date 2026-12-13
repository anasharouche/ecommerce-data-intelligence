import type { ReactNode } from 'react'

import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton'
import { ScopeLabel } from '@/components/ScopeLabel'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

interface ChartCardProps {
  title: string
  description: string
  scope: string
  children: ReactNode
  controls?: ReactNode
  loading?: boolean
  empty?: boolean
  error?: unknown
  stale?: boolean
  requestRetry?: () => void
}

export function ChartCard({
  title,
  description,
  scope,
  children,
  controls,
  loading = false,
  empty = false,
  error,
  stale = false,
  requestRetry,
}: ChartCardProps) {
  return (
    <Card>
      <CardHeader>
        <ScopeLabel>{scope}</ScopeLabel>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
        {controls ? <CardAction>{controls}</CardAction> : null}
      </CardHeader>
      <CardContent className="min-h-72">
        {error && !stale ? (
          <ErrorState error={error} onRetry={requestRetry} />
        ) : loading ? (
          <LoadingSkeleton className="pt-12" label={`Loading ${title}`} lines={5} />
        ) : empty ? (
          <EmptyState />
        ) : (
          <>
            {error ? <ErrorState error={error} onRetry={requestRetry} stale /> : null}
            {children}
          </>
        )}
      </CardContent>
    </Card>
  )
}
