import { useQuery } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'

import type { MLEvaluationSummaryResponse } from '@/api/contracts/types'
import {
  mlLimitationsQueryOptions,
  mlMetadataQueryOptions,
  mlMonthlyQueryOptions,
  mlSummaryQueryOptions,
} from '@/api/query-options'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatMonthLabel } from '@/lib/format'

import { MlMetricCard } from './MlMetricCard'
import { MlExperimentMetadata } from './MlExperimentMetadata'
import { MlGovernanceDecisions, MlPublishedNotices } from './MlGovernance'
import { MlMonthlyEvaluations } from './MlMonthlyEvaluations'

function EvidenceSection({
  title,
  pending,
  fetching,
  error,
  onRefresh,
  children,
}: {
  title: string
  pending: boolean
  fetching: boolean
  error: unknown
  onRefresh: () => void
  children: ReactNode
}) {
  return (
    <Card className="min-w-0" role="region" aria-label={title}>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg">{title}</h2>
        </CardTitle>
        {children && !error ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2 h-auto w-fit max-w-full py-1.5 whitespace-normal"
            disabled={fetching}
            onClick={onRefresh}
          >
            {fetching ? `Refreshing ${title}…` : `Refresh ${title}`}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <ErrorState
            error={error}
            stale={Boolean(children)}
            onRetry={onRefresh}
            tone="neutral"
          />
        ) : null}
        {children ??
          (pending ? (
            <LoadingSkeleton label={`Loading ${title}`} lines={3} />
          ) : error ? null : (
            <EmptyState description="No historical evidence was returned for this section." />
          ))}
      </CardContent>
    </Card>
  )
}

function EvaluationMetrics({
  summary,
}: {
  summary: MLEvaluationSummaryResponse['data']
}) {
  const { period, population, global_metrics: metrics, top_10_percent: top } = summary
  const [firstMonth] = period.months
  const lastMonth = period.months.at(-1)
  const periodLabel =
    firstMonth && lastMonth
      ? `${formatMonthLabel(firstMonth)} – ${formatMonthLabel(lastMonth)}`
      : 'Not available'
  const grid = 'grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3'

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Evaluation period: {periodLabel}. Population counts cover delivered and
        evaluable orders.
      </p>
      <div className={grid}>
        <MlMetricCard
          label="Evaluated orders"
          value={population.total_orders}
          kind="count"
        />
        <MlMetricCard
          label="Delayed orders"
          value={population.delayed_orders}
          kind="count"
        />
        <MlMetricCard
          label="On-time orders"
          value={population.on_time_orders}
          kind="count"
        />
        <MlMetricCard
          label="Delay prevalence"
          value={population.prevalence}
          kind="ratio"
        />
      </div>
      <p className="font-medium">Global historical metrics</p>
      <div className={grid}>
        <MlMetricCard
          label="Average precision"
          value={metrics.average_precision}
          kind="score"
          description="Precision–recall ranking summary."
        />
        <MlMetricCard
          label="ROC AUC"
          value={metrics.roc_auc}
          kind="score"
          description="Discrimination between delayed and on-time orders."
        />
        <MlMetricCard
          label="Brier score"
          value={metrics.brier_score}
          kind="score"
          description="Mean squared error of the historical scores against observed outcomes."
        />
        <MlMetricCard
          label="Log loss"
          value={metrics.log_loss}
          kind="score"
          description="Historical loss that penalizes confident errors."
        />
        <MlMetricCard
          label="Expected calibration error (ECE)"
          value={metrics.ece}
          kind="score"
          description="Historical gap between scores and observed frequencies."
        />
      </div>
      <div className="space-y-1">
        <p className="font-medium">Retrospective monthly Top 10% results</p>
        <p className="text-sm text-muted-foreground">
          Selections were simulated on complete monthly batches and combined for this
          historical summary.
        </p>
      </div>
      <div className={grid}>
        <MlMetricCard label="Orders selected" value={top.alerts} kind="count" />
        <MlMetricCard
          label="Selection rate"
          value={top.alert_rate}
          kind="ratio"
          description="Share of evaluated orders selected."
        />
        <MlMetricCard label="True positives" value={top.true_positives} kind="count" />
        <MlMetricCard
          label="False positives"
          value={top.false_positives}
          kind="count"
        />
        <MlMetricCard
          label="False negatives"
          value={top.false_negatives}
          kind="count"
        />
        <MlMetricCard
          label="Top 10% precision"
          value={top.precision}
          kind="ratio"
          description="Share of selected orders that were delayed."
        />
        <MlMetricCard
          label="Top 10% recall"
          value={top.recall}
          kind="ratio"
          description="Share of delayed orders that were selected."
        />
        <MlMetricCard
          label="Top 10% lift"
          value={top.lift}
          kind="multiple"
          description="Precision relative to the evaluation population’s delay prevalence."
        />
      </div>
    </>
  )
}

export function MlInsightsPage() {
  const overview = useQuery(mlMetadataQueryOptions())
  const evaluation = useQuery(mlSummaryQueryOptions())
  const monthly = useQuery(mlMonthlyQueryOptions())
  const limitations = useQuery(mlLimitationsQueryOptions())
  const historical = overview.data?.data
  const summary = evaluation.data?.data.data
  const months = monthly.data?.data.data
  const publication = limitations.data?.data

  return (
    <>
      <PageHeader
        title="Historical ML Insights"
        subtitle="Frozen aggregate results from the historical delivery-delay experiment."
        scope="Historical experimental evaluation"
      />
      <div className="space-y-5">
        <Alert
          className="border-warning-foreground/30 bg-warning text-warning-foreground"
          data-testid="ml-warning"
        >
          <ShieldCheck aria-hidden="true" />
          <AlertTitle>Historical experimental evidence only</AlertTitle>
          <AlertDescription className="text-warning-foreground">
            <p>
              No inference, prediction, operational scoring, alerting, or automated use
              is permitted. Historical ranking scores are not calibrated probabilities.
              The holdout remains locked.
            </p>
            <ul className="flex flex-wrap gap-x-6 gap-y-1 font-semibold">
              <li>Production Readiness: NO-GO</li>
              <li>Generalization: NO-GO</li>
            </ul>
          </AlertDescription>
        </Alert>
        <EvidenceSection
          title="Historical overview"
          pending={overview.isPending}
          fetching={overview.isFetching}
          error={overview.error}
          onRefresh={() => void overview.refetch()}
        >
          {historical ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">Experiment version</dt>
                <dd className="mt-1 font-medium wrap-anywhere">
                  {historical.data.model.version}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">
                  Experimental evaluation
                </dt>
                <dd className="mt-1 font-medium">
                  {historical.meta.governance.experimental_evaluation} — historical
                  procedure only
                </dd>
              </div>
            </dl>
          ) : null}
        </EvidenceSection>
        <EvidenceSection
          title="Evaluation metrics"
          pending={evaluation.isPending}
          fetching={evaluation.isFetching}
          error={evaluation.error}
          onRefresh={() => void evaluation.refetch()}
        >
          {summary ? <EvaluationMetrics summary={summary} /> : null}
        </EvidenceSection>
        <EvidenceSection
          title="Monthly evaluations"
          pending={monthly.isPending}
          fetching={monthly.isFetching}
          error={monthly.error}
          onRefresh={() => void monthly.refetch()}
        >
          {months?.length ? <MlMonthlyEvaluations months={months} /> : null}
        </EvidenceSection>
        <EvidenceSection
          title="Historical experiment metadata"
          pending={overview.isPending}
          fetching={overview.isFetching}
          error={overview.error}
          onRefresh={() => void overview.refetch()}
        >
          {historical ? (
            <MlExperimentMetadata report={historical} period={summary?.period} />
          ) : null}
        </EvidenceSection>
        <section aria-labelledby="ml-governance-heading" className="space-y-4">
          <MlGovernanceDecisions governance={publication?.meta.governance} />
          <EvidenceSection
            title="Published limitations and warnings"
            pending={limitations.isPending}
            fetching={limitations.isFetching}
            error={limitations.error}
            onRefresh={() => void limitations.refetch()}
          >
            {publication ? <MlPublishedNotices report={publication} /> : null}
          </EvidenceSection>
        </section>
      </div>
    </>
  )
}
