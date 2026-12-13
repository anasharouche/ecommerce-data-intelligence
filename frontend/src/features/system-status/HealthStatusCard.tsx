import {
  Activity,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Database,
  LoaderCircle,
  type LucideIcon,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export type HealthTone = 'error' | 'loading' | 'success' | 'unknown' | 'warning'

interface HealthStatusCardProps {
  description: string
  detail: string
  isRefreshing: boolean
  lastAttemptedAt: number | null
  lastSuccessfulAt: number | null
  lastVerifiedLabel?: string | undefined
  requestId?: string | undefined
  service?: string | undefined
  stale: boolean
  status: string
  testId: string
  title: string
  tone: HealthTone
  version?: string | undefined
  variant: 'api' | 'database'
}

const tones: Record<HealthTone, string> = {
  error: 'border-destructive/30 bg-destructive/10 text-destructive',
  loading: 'border-border bg-muted text-muted-foreground',
  success: 'border-success-foreground/25 bg-success text-success-foreground',
  unknown: 'border-border bg-muted text-muted-foreground',
  warning: 'border-warning-foreground/25 bg-warning text-warning-foreground',
}

const statusIcons: Record<HealthTone, LucideIcon> = {
  error: CircleAlert,
  loading: LoaderCircle,
  success: CircleCheck,
  unknown: CircleHelp,
  warning: CircleAlert,
}

function formatCheckTime(value: number | null): string {
  if (value === null) return 'Not recorded'
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(value)
}

export function HealthStatusCard({
  description,
  detail,
  isRefreshing,
  lastAttemptedAt,
  lastSuccessfulAt,
  lastVerifiedLabel,
  requestId,
  service,
  stale,
  status,
  testId,
  title,
  tone,
  version,
  variant,
}: HealthStatusCardProps) {
  const ResourceIcon = variant === 'api' ? Activity : Database
  const StatusIcon = statusIcons[tone]

  return (
    <Card
      className="h-full rounded-xl border bg-card shadow-[var(--shadow-sm)]"
      data-testid={testId}
    >
      <CardHeader>
        <CardTitle
          className="flex items-center gap-2 text-lg"
          role="heading"
          aria-level={2}
        >
          <ResourceIcon aria-hidden="true" className="size-5 text-primary" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <Badge className={tones[tone]} variant="outline">
            <StatusIcon
              aria-hidden="true"
              className={
                tone === 'loading' ? 'animate-spin motion-reduce:animate-none' : ''
              }
            />
            <span
              role="status"
              aria-label={status}
              aria-live="polite"
              aria-atomic="true"
            >
              {status}
            </span>
          </Badge>
          {isRefreshing ? (
            <span className="text-xs font-medium text-muted-foreground">
              Refreshing…
            </span>
          ) : null}
          {stale ? (
            <Badge variant="outline" className="border-warning-foreground/30">
              Stale verification
            </Badge>
          ) : null}
        </div>

        <p className="text-sm leading-6 text-muted-foreground">{detail}</p>

        {service || version ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {service ? (
              <>
                <dt className="text-muted-foreground">Service</dt>
                <dd className="font-medium text-foreground">{service}</dd>
              </>
            ) : null}
            {version ? (
              <>
                <dt className="text-muted-foreground">Version</dt>
                <dd className="font-medium text-foreground">{version}</dd>
              </>
            ) : null}
          </dl>
        ) : null}

        <dl className="grid gap-3 border-t pt-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Last attempted check</dt>
            <dd
              className="mt-1 font-medium text-foreground"
              data-testid={`${testId}-attempt`}
            >
              {formatCheckTime(lastAttemptedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Last successful check</dt>
            <dd className="mt-1 font-medium text-foreground">
              {formatCheckTime(lastSuccessfulAt)}
            </dd>
          </div>
        </dl>

        {lastVerifiedLabel ? (
          <p className="text-xs text-muted-foreground">
            Last verified: <span className="font-medium">{lastVerifiedLabel}</span>
            {stale ? ' (stale)' : ''}
          </p>
        ) : null}
        {requestId ? (
          <p className="truncate font-mono text-[0.7rem] text-muted-foreground">
            Request ID: {requestId}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
