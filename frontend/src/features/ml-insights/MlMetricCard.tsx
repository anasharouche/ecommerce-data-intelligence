import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { formatMetric, formatMlRatio } from '@/lib/format'

export function MlMetricCard({
  label,
  value,
  kind,
  description,
}: {
  label: string
  value: number | null | undefined
  kind: 'count' | 'ratio' | 'score' | 'multiple'
  description?: string
}) {
  let display = 'Not available'
  if (value != null) {
    if (kind === 'count') display = value.toLocaleString('en-US')
    else if (kind === 'ratio') display = formatMlRatio(value, 4)
    else display = `${formatMetric(value, 6)}${kind === 'multiple' ? '×' : ''}`
  }

  return (
    <Card className="min-w-0 gap-2 py-3" aria-label={label}>
      <CardHeader className="px-4">
        <h3 className="text-sm font-medium">{label}</h3>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="px-4">
        <p className="text-xl font-semibold wrap-anywhere tabular-nums">
          {display}
          {value != null && kind !== 'count' ? (
            <span className="sr-only">
              {' '}
              Source {kind}: {value}
            </span>
          ) : null}
        </p>
      </CardContent>
    </Card>
  )
}
