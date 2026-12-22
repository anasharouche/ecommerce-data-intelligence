import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type {
  CustomerSatisfactionResponse,
  DeliverySatisfactionResponse,
} from '@/api/contracts/types'
import Decimal from 'decimal.js'
import type { EChartsCoreOption } from 'echarts/core'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'

import {
  deliverySatisfactionQueryOptions,
  monthlyReviewsQueryOptions,
  overviewQueryOptions,
} from '@/api/query-options'
import { ChartCard } from '@/components/analytics/ChartCard'
import { EChart } from '@/components/analytics/EChart'
import { KpiCard } from '@/components/analytics/KpiCard'
import {
  MonthRangeFilter,
  type AppliedMonthRange,
} from '@/components/analytics/MonthRangeFilter'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton'
import { PageHeader } from '@/components/PageHeader'
import { ScopeLabel } from '@/components/ScopeLabel'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { toChartNumber } from '@/lib/chart'
import { formatAnalyticsPercentage, formatMetric, formatMonthLabel } from '@/lib/format'

type ReviewRow = CustomerSatisfactionResponse['data'][number]
type DeliverySatisfactionRow = DeliverySatisfactionResponse['data'][number]

const monthInput = (value: string | null) =>
  value?.match(/^\d{4}-\d{2}-01$/) ? value.slice(0, 7) : ''

const weightedSatisfaction = (positiveReviews: number, totalReviews: number) =>
  totalReviews === 0
    ? null
    : new Decimal(positiveReviews).times(100).dividedBy(totalReviews).toFixed(2)

const deliveryStatusLabel = (status: DeliverySatisfactionRow['delivery_status']) =>
  status === 'on_time' ? 'On time' : status === 'delayed' ? 'Delayed' : 'Unknown'

export function CustomersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const startDate = searchParams.get('start') ?? undefined
  const endDate = searchParams.get('end') ?? undefined
  const monthlyParams = useMemo(
    () => ({
      ...(startDate ? { start_date: startDate } : {}),
      ...(endDate ? { end_date: endDate } : {}),
    }),
    [endDate, startDate],
  )

  const overview = useQuery(overviewQueryOptions())
  const monthly = useQuery({
    ...monthlyReviewsQueryOptions(monthlyParams),
    placeholderData: keepPreviousData,
  })
  const delivery = useQuery(deliverySatisfactionQueryOptions())
  const global = overview.data?.data.data
  const months = useMemo(() => monthly.data?.data.data ?? [], [monthly.data])
  const deliveryRows = useMemo(() => delivery.data?.data.data ?? [], [delivery.data])
  const labels = months.map((row) => formatMonthLabel(row.review_month.slice(0, 7)))

  const totals = useMemo(
    () =>
      months.reduce(
        (sum, row) => ({
          totalReviews: sum.totalReviews + row.total_reviews,
          reviewedOrders: sum.reviewedOrders + row.reviewed_orders,
          positiveReviews: sum.positiveReviews + row.positive_reviews,
          neutralReviews: sum.neutralReviews + row.neutral_reviews,
          negativeReviews: sum.negativeReviews + row.negative_reviews,
        }),
        {
          totalReviews: 0,
          reviewedOrders: 0,
          positiveReviews: 0,
          neutralReviews: 0,
          negativeReviews: 0,
        },
      ),
    [months],
  )
  const filteredSatisfaction = weightedSatisfaction(
    totals.positiveReviews,
    totals.totalReviews,
  )

  const applyRange = (range: AppliedMonthRange) => {
    const next = new URLSearchParams(searchParams)
    if (range.start_date) next.set('start', range.start_date)
    else next.delete('start')
    if (range.end_date) next.set('end', range.end_date)
    else next.delete('end')
    setSearchParams(next, { replace: true })
  }
  const resetRange = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('start')
    next.delete('end')
    setSearchParams(next, { replace: true })
  }

  const grid = { left: 16, right: 20, top: 48, bottom: 72, containLabel: true }
  const volumeOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid,
    xAxis: { type: 'category', data: labels },
    yAxis: { type: 'value', name: 'Count' },
    series: [
      {
        name: 'Reviews',
        type: 'bar',
        data: months.map((row) => row.total_reviews),
      },
      {
        name: 'Reviewed orders',
        type: 'bar',
        data: months.map((row) => row.reviewed_orders),
      },
    ],
  }
  const sentimentOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid,
    xAxis: { type: 'category', data: labels },
    yAxis: { type: 'value', name: 'Reviews' },
    series: [
      {
        name: 'Positive',
        type: 'bar',
        stack: 'reviews',
        data: months.map((row) => row.positive_reviews),
      },
      {
        name: 'Neutral',
        type: 'bar',
        stack: 'reviews',
        data: months.map((row) => row.neutral_reviews),
      },
      {
        name: 'Negative',
        type: 'bar',
        stack: 'reviews',
        data: months.map((row) => row.negative_reviews),
      },
    ],
  }
  const satisfactionOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid,
    xAxis: { type: 'category', data: labels },
    yAxis: { type: 'value', name: '%', min: 0, max: 100 },
    series: [
      {
        name: 'Satisfaction',
        type: 'line',
        connectNulls: false,
        data: months.map((row) =>
          row.satisfaction_rate === null ? null : toChartNumber(row.satisfaction_rate),
        ),
      },
      {
        name: 'Dissatisfaction',
        type: 'line',
        connectNulls: false,
        data: months.map((row) =>
          row.dissatisfaction_rate === null
            ? null
            : toChartNumber(row.dissatisfaction_rate),
        ),
      },
    ],
  }
  const scoreOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    grid: { left: 16, right: 20, top: 32, bottom: 48, containLabel: true },
    xAxis: { type: 'category', data: labels },
    yAxis: { type: 'value', name: 'Score', min: 1, max: 5 },
    series: [
      {
        name: 'Average review score',
        type: 'line',
        connectNulls: false,
        data: months.map((row) =>
          row.avg_review_score === null ? null : toChartNumber(row.avg_review_score),
        ),
      },
    ],
  }
  const deliveryLabels = deliveryRows.map((row) =>
    deliveryStatusLabel(row.delivery_status),
  )
  const deliveryOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid,
    xAxis: { type: 'category', data: deliveryLabels, axisLabel: { interval: 0 } },
    yAxis: [
      { type: 'value', name: '%', min: 0, max: 100 },
      { type: 'value', name: 'Score', min: 1, max: 5 },
    ],
    series: [
      {
        name: 'Satisfaction',
        type: 'bar',
        data: deliveryRows.map((row) =>
          row.satisfaction_rate === null ? null : toChartNumber(row.satisfaction_rate),
        ),
      },
      {
        name: 'Dissatisfaction',
        type: 'bar',
        data: deliveryRows.map((row) =>
          row.dissatisfaction_rate === null
            ? null
            : toChartNumber(row.dissatisfaction_rate),
        ),
      },
      {
        name: 'Average review score',
        type: 'line',
        yAxisIndex: 1,
        connectNulls: false,
        data: deliveryRows.map((row) =>
          row.avg_review_score === null ? null : toChartNumber(row.avg_review_score),
        ),
      },
    ],
  }

  return (
    <>
      <PageHeader
        title="Customer Experience"
        subtitle="Review-month trends and descriptive delivery-satisfaction associations."
        scope="All-time review KPIs · filtered review months · all-time delivery comparison"
      />

      <section
        aria-label="Global review key performance indicators"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        <GlobalKpi
          label="Total Reviews"
          value={global ? global.total_reviews.toLocaleString('en-US') : null}
          description="Individual reviews, not distinct reviewed orders."
          query={overview}
        />
        <GlobalKpi
          label="Average Review Score"
          value={global ? formatMetric(global.avg_review_score) : null}
          unit="/ 5"
          query={overview}
        />
        <GlobalKpi
          label="Customer Satisfaction Rate"
          value={global ? formatAnalyticsPercentage(global.satisfaction_rate) : null}
          description="Individual reviews scored 4 or 5."
          query={overview}
        />
      </section>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <MonthRangeFilter
          value={{
            start: monthInput(startDate ?? null),
            end: monthInput(endDate ?? null),
          }}
          onApply={applyRange}
          onReset={resetRange}
        />
        <Button type="button" variant="outline" onClick={() => void monthly.refetch()}>
          Refresh monthly reviews
        </Button>
      </div>

      <ReviewSummary
        rows={months}
        totals={totals}
        satisfactionRate={filteredSatisfaction}
        query={monthly}
      />

      <section
        aria-label="Monthly review analytics"
        className="mt-6 grid gap-6 xl:grid-cols-2"
      >
        <ReviewChart
          title="Monthly Review Volumes"
          description="Individual reviews and distinct reviewed orders are separate measures."
          rows={months}
          query={monthly}
          option={volumeOption}
          value={(row) =>
            `${row.total_reviews.toLocaleString('en-US')} reviews; ${row.reviewed_orders.toLocaleString('en-US')} reviewed orders`
          }
        />
        <ReviewChart
          title="Review Sentiment Counts"
          description="Positive, neutral, and negative reviews form an additive partition; no star distribution is inferred."
          rows={months}
          query={monthly}
          option={sentimentOption}
          value={(row) =>
            `${row.positive_reviews.toLocaleString('en-US')} positive; ${row.neutral_reviews.toLocaleString('en-US')} neutral; ${row.negative_reviews.toLocaleString('en-US')} negative`
          }
        />
        <ReviewChart
          title="Satisfaction Trend"
          description="Direct monthly percentages on the API 0–100 scale; missing values remain gaps."
          rows={months}
          query={monthly}
          option={satisfactionOption}
          value={(row) =>
            `${formatAnalyticsPercentage(row.satisfaction_rate)} satisfied; ${formatAnalyticsPercentage(row.dissatisfaction_rate)} dissatisfied`
          }
        />
        <ReviewChart
          title="Average Review Score Trend"
          description="Direct monthly average score; missing values remain gaps and are not recomputed."
          rows={months}
          query={monthly}
          option={scoreOption}
          value={(row) => `${formatMetric(row.avg_review_score)} / 5`}
        />
      </section>

      <div className="mt-6">
        <ChartCard
          title="Delivery Satisfaction Comparison"
          description="All-time descriptive association by delivery status; it does not establish that delivery timing caused review outcomes."
          scope="All time · independent of review-month filter"
          controls={
            <Button
              type="button"
              variant="outline"
              onClick={() => void delivery.refetch()}
            >
              Refresh comparison
            </Button>
          }
          loading={delivery.isPending}
          empty={deliveryRows.length === 0}
          error={delivery.error}
          stale={Boolean(delivery.error && delivery.data)}
          requestRetry={() => void delivery.refetch()}
        >
          <EChart
            option={deliveryOption}
            description="Satisfaction, dissatisfaction, and average review score by delivery status; exact review and reviewed-order values follow."
            alternative={<DeliveryComparisonTable rows={deliveryRows} />}
          />
        </ChartCard>
      </div>
    </>
  )
}

type QueryState = {
  isPending: boolean
  error: unknown
  data: unknown
  refetch: () => Promise<unknown>
}

function GlobalKpi({
  label,
  value,
  description,
  unit,
  query,
}: {
  label: string
  value: string | null
  description?: string
  unit?: string
  query: QueryState
}) {
  return (
    <KpiCard
      label={label}
      value={value}
      scope="All time"
      {...(description ? { description } : {})}
      {...(unit ? { unit } : {})}
      loading={query.isPending}
      error={query.error}
      stale={Boolean(query.error && query.data)}
      onRetry={() => void query.refetch()}
    />
  )
}

function ReviewSummary({
  rows,
  totals,
  satisfactionRate,
  query,
}: {
  rows: readonly ReviewRow[]
  totals: {
    totalReviews: number
    reviewedOrders: number
    positiveReviews: number
    neutralReviews: number
    negativeReviews: number
  }
  satisfactionRate: string | null
  query: QueryState
}) {
  const stale = Boolean(query.error && query.data)
  return (
    <Card className="mt-6">
      <CardHeader>
        <ScopeLabel>Filtered review months</ScopeLabel>
        <CardTitle>
          <h2>Filtered Review Summary</h2>
        </CardTitle>
        <CardDescription>
          Reviews and reviewed orders remain distinct. Satisfaction uses summed positive
          reviews over summed reviews, never an average of monthly rates.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {query.error && !stale ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : query.isPending ? (
          <LoadingSkeleton label="Loading filtered review summary" lines={3} />
        ) : rows.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            {query.error ? (
              <ErrorState
                error={query.error}
                onRetry={() => void query.refetch()}
                stale
              />
            ) : null}
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <SummaryMetric label="Total reviews" value={totals.totalReviews} />
              <SummaryMetric label="Reviewed orders" value={totals.reviewedOrders} />
              <SummaryMetric label="Positive reviews" value={totals.positiveReviews} />
              <SummaryMetric label="Neutral reviews" value={totals.neutralReviews} />
              <SummaryMetric label="Negative reviews" value={totals.negativeReviews} />
              <SummaryMetric
                label="Weighted satisfaction rate"
                value={formatAnalyticsPercentage(satisfactionRate)}
              />
            </dl>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function SummaryMetric({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border bg-muted/20 p-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">
        {typeof value === 'number' ? value.toLocaleString('en-US') : value}
      </dd>
    </div>
  )
}

function ReviewChart({
  title,
  description,
  rows,
  query,
  option,
  value,
}: {
  title: string
  description: string
  rows: readonly ReviewRow[]
  query: QueryState
  option: EChartsCoreOption
  value: (row: ReviewRow) => string
}) {
  return (
    <ChartCard
      title={title}
      description={description}
      scope="Filtered review months"
      loading={query.isPending}
      empty={rows.length === 0}
      error={query.error}
      stale={Boolean(query.error && query.data)}
      requestRetry={() => void query.refetch()}
    >
      <EChart
        option={option}
        description={`${title} by review month; exact loaded values are available below.`}
        alternative={
          <ul className="space-y-1">
            {rows.map((row) => (
              <li
                key={row.review_month}
                className="flex flex-wrap justify-between gap-3"
              >
                <span>{formatMonthLabel(row.review_month.slice(0, 7))}</span>
                <span className="tabular-nums">{value(row)}</span>
              </li>
            ))}
          </ul>
        }
      />
    </ChartCard>
  )
}

function DeliveryComparisonTable({
  rows,
}: {
  rows: readonly DeliverySatisfactionRow[]
}) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-max border-collapse text-sm">
        <caption className="sr-only">Delivery satisfaction exact values</caption>
        <thead className="bg-muted/70 text-left">
          <tr>
            {[
              'Delivery status',
              'Reviews',
              'Reviewed orders',
              'Average score',
              'Positive reviews',
              'Negative reviews',
              'Satisfaction',
              'Dissatisfaction',
            ].map((header) => (
              <th key={header} scope="col" className="border-b px-3 py-2 font-semibold">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.delivery_status}
              className="odd:bg-background even:bg-muted/30"
            >
              <td className="border-b px-3 py-2">
                {deliveryStatusLabel(row.delivery_status)}
              </td>
              <td className="border-b px-3 py-2 tabular-nums">{row.total_reviews}</td>
              <td className="border-b px-3 py-2 tabular-nums">{row.reviewed_orders}</td>
              <td className="border-b px-3 py-2 tabular-nums">
                {formatMetric(row.avg_review_score)}
              </td>
              <td className="border-b px-3 py-2 tabular-nums">
                {row.positive_reviews}
              </td>
              <td className="border-b px-3 py-2 tabular-nums">
                {row.negative_reviews}
              </td>
              <td className="border-b px-3 py-2 tabular-nums">
                {formatAnalyticsPercentage(row.satisfaction_rate)}
              </td>
              <td className="border-b px-3 py-2 tabular-nums">
                {formatAnalyticsPercentage(row.dissatisfaction_rate)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
