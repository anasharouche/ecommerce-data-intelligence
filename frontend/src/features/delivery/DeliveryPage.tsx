import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { DeliveryPerformanceResponse } from '@/api/contracts/types'
import Decimal from 'decimal.js'
import type { EChartsCoreOption } from 'echarts/core'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'

import { monthlyDeliveryQueryOptions, overviewQueryOptions } from '@/api/query-options'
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

type DeliveryRow = DeliveryPerformanceResponse['data'][number]

const monthInput = (value: string | null) =>
  value?.match(/^\d{4}-\d{2}-01$/) ? value.slice(0, 7) : ''

const weightedRate = (numerator: number, denominator: number) =>
  denominator === 0
    ? null
    : new Decimal(numerator).times(100).dividedBy(denominator).toFixed(2)

export function DeliveryPage() {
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
    ...monthlyDeliveryQueryOptions(monthlyParams),
    placeholderData: keepPreviousData,
  })
  const global = overview.data?.data.data
  const months = useMemo(() => monthly.data?.data.data ?? [], [monthly.data])
  const labels = months.map((row) => formatMonthLabel(row.purchase_month.slice(0, 7)))

  const totals = useMemo(
    () =>
      months.reduce(
        (sum, row) => ({
          totalOrders: sum.totalOrders + row.total_orders,
          deliveredOrders: sum.deliveredOrders + row.delivered_orders,
          evaluatedOrders: sum.evaluatedOrders + row.evaluated_orders,
          delayedOrders: sum.delayedOrders + row.delayed_orders,
          onTimeOrders: sum.onTimeOrders + row.on_time_orders,
          unknownStatus: sum.unknownStatus + row.unknown_delivery_status,
        }),
        {
          totalOrders: 0,
          deliveredOrders: 0,
          evaluatedOrders: 0,
          delayedOrders: 0,
          onTimeOrders: 0,
          unknownStatus: 0,
        },
      ),
    [months],
  )
  const filteredDelayRate = weightedRate(totals.delayedOrders, totals.evaluatedOrders)
  const filteredOnTimeRate = weightedRate(totals.onTimeOrders, totals.evaluatedOrders)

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
    yAxis: { type: 'value', name: 'Orders' },
    series: [
      {
        name: 'Total orders',
        type: 'bar',
        data: months.map((row) => row.total_orders),
      },
      {
        name: 'Delivered orders',
        type: 'bar',
        data: months.map((row) => row.delivered_orders),
      },
      {
        name: 'Evaluated orders',
        type: 'bar',
        data: months.map((row) => row.evaluated_orders),
      },
    ],
  }
  const statusOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid,
    xAxis: { type: 'category', data: labels },
    yAxis: { type: 'value', name: 'Orders' },
    series: [
      {
        name: 'Delayed',
        type: 'bar',
        data: months.map((row) => row.delayed_orders),
      },
      {
        name: 'On time',
        type: 'bar',
        data: months.map((row) => row.on_time_orders),
      },
      {
        name: 'Unknown status',
        type: 'bar',
        data: months.map((row) => row.unknown_delivery_status),
      },
    ],
  }
  const ratesOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid,
    xAxis: { type: 'category', data: labels },
    yAxis: { type: 'value', name: '%', min: 0, max: 100 },
    series: [
      {
        name: 'Delay rate',
        type: 'line',
        connectNulls: false,
        data: months.map((row) =>
          row.delay_rate === null ? null : toChartNumber(row.delay_rate),
        ),
      },
      {
        name: 'On-time rate',
        type: 'line',
        connectNulls: false,
        data: months.map((row) =>
          row.on_time_rate === null ? null : toChartNumber(row.on_time_rate),
        ),
      },
    ],
  }
  const durationOption = lineOption(
    labels,
    months.map((row) => row.avg_delivery_days),
    'Average delivery days',
  )
  const differenceOption = lineOption(
    labels,
    months.map((row) => row.avg_delivery_delay_days),
    'Average delivery difference',
  )

  return (
    <>
      <PageHeader
        title="Delivery Analytics"
        subtitle="Global delivery context and purchase-month performance without overlapping population totals."
        scope="All-time KPIs · filtered purchase months"
      />

      <section
        aria-label="Global delivery key performance indicators"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
      >
        <GlobalKpi
          label="Total Orders"
          value={global ? global.total_orders.toLocaleString('en-US') : null}
          description="All orders in the global overview."
          query={overview}
        />
        <GlobalKpi
          label="Delivered Orders"
          value={global ? global.delivered_orders.toLocaleString('en-US') : null}
          query={overview}
        />
        <GlobalKpi
          label="Delayed Orders"
          value={global ? global.delayed_orders.toLocaleString('en-US') : null}
          query={overview}
        />
        <GlobalKpi
          label="Delay Rate"
          value={global ? formatAnalyticsPercentage(global.delay_rate) : null}
          description="Delayed orders over evaluated orders."
          query={overview}
        />
        <GlobalKpi
          label="Average Delivery Days"
          value={global ? formatMetric(global.avg_delivery_days) : null}
          description="Global average from Overview."
          query={overview}
          unit="days"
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
          Refresh monthly delivery
        </Button>
      </div>

      <PeriodSummary
        rows={months}
        totals={totals}
        delayRate={filteredDelayRate}
        onTimeRate={filteredOnTimeRate}
        query={monthly}
      />

      <section
        aria-label="Monthly delivery analytics"
        className="mt-6 grid gap-6 xl:grid-cols-2"
      >
        <DeliveryChart
          title="Order and Delivery Volumes"
          description="Grouped monthly totals; total, delivered, and evaluated populations overlap and are not stacked."
          rows={months}
          query={monthly}
          option={volumeOption}
          value={(row) =>
            `${row.total_orders.toLocaleString('en-US')} total; ${row.delivered_orders.toLocaleString('en-US')} delivered; ${row.evaluated_orders.toLocaleString('en-US')} evaluated`
          }
        />
        <DeliveryChart
          title="Evaluated Delivery Status"
          description="Delayed and on-time orders partition evaluated orders; unknown status is shown separately."
          rows={months}
          query={monthly}
          option={statusOption}
          value={(row) =>
            `${row.delayed_orders.toLocaleString('en-US')} delayed; ${row.on_time_orders.toLocaleString('en-US')} on time; ${row.unknown_delivery_status.toLocaleString('en-US')} unknown`
          }
        />
        <DeliveryChart
          title="Monthly Delivery Rates"
          description="Direct monthly percentages over evaluated orders; missing rates remain gaps."
          rows={months}
          query={monthly}
          option={ratesOption}
          value={(row) =>
            `${formatAnalyticsPercentage(row.delay_rate)} delayed; ${formatAnalyticsPercentage(row.on_time_rate)} on time`
          }
        />
        <DeliveryChart
          title="Average Delivery Duration"
          description="Average delivery days by purchase month; missing values remain gaps."
          rows={months}
          query={monthly}
          option={durationOption}
          value={(row) => `${formatMetric(row.avg_delivery_days)} days`}
        />
        <DeliveryChart
          title="Average Delivery Difference"
          description="Average days relative to estimate; negative values indicate earlier delivery and are preserved."
          rows={months}
          query={monthly}
          option={differenceOption}
          value={(row) => `${formatMetric(row.avg_delivery_delay_days)} days`}
          className="xl:col-span-2"
        />
      </section>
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

function PeriodSummary({
  rows,
  totals,
  delayRate,
  onTimeRate,
  query,
}: {
  rows: readonly DeliveryRow[]
  totals: {
    totalOrders: number
    deliveredOrders: number
    evaluatedOrders: number
    delayedOrders: number
    onTimeOrders: number
    unknownStatus: number
  }
  delayRate: string | null
  onTimeRate: string | null
  query: QueryState
}) {
  const stale = Boolean(query.error && query.data)
  return (
    <Card className="mt-6">
      <CardHeader>
        <ScopeLabel>Filtered purchase months</ScopeLabel>
        <CardTitle>
          <h2>Filtered Delivery Summary</h2>
        </CardTitle>
        <CardDescription>
          Counts are summed across loaded months. Rates use summed evaluated-order
          denominators, never averages of monthly percentages.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {query.error && !stale ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : query.isPending ? (
          <LoadingSkeleton label="Loading filtered delivery summary" lines={3} />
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
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SummaryMetric label="Total orders" value={totals.totalOrders} />
              <SummaryMetric label="Delivered orders" value={totals.deliveredOrders} />
              <SummaryMetric label="Evaluated orders" value={totals.evaluatedOrders} />
              <SummaryMetric label="Delayed orders" value={totals.delayedOrders} />
              <SummaryMetric label="On-time orders" value={totals.onTimeOrders} />
              <SummaryMetric label="Unknown status" value={totals.unknownStatus} />
              <SummaryMetric
                label="Weighted delay rate"
                value={formatAnalyticsPercentage(delayRate)}
              />
              <SummaryMetric
                label="Weighted on-time rate"
                value={formatAnalyticsPercentage(onTimeRate)}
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

function lineOption(
  labels: readonly string[],
  values: readonly (string | null)[],
  name: string,
): EChartsCoreOption {
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 16, right: 20, top: 32, bottom: 48, containLabel: true },
    xAxis: { type: 'category', data: labels },
    yAxis: { type: 'value', name: 'Days', scale: false },
    series: [
      {
        name,
        type: 'line',
        connectNulls: false,
        data: values.map((value) => (value === null ? null : toChartNumber(value))),
      },
    ],
  }
}

function DeliveryChart({
  title,
  description,
  rows,
  query,
  option,
  value,
  className,
}: {
  title: string
  description: string
  rows: readonly DeliveryRow[]
  query: QueryState
  option: EChartsCoreOption
  value: (row: DeliveryRow) => string
  className?: string
}) {
  return (
    <div className={className}>
      <ChartCard
        title={title}
        description={description}
        scope="Filtered purchase months"
        loading={query.isPending}
        empty={rows.length === 0}
        error={query.error}
        stale={Boolean(query.error && query.data)}
        requestRetry={() => void query.refetch()}
      >
        <EChart
          option={option}
          description={`${title} by purchase month; exact loaded values are available below.`}
          alternative={
            <ul className="space-y-1">
              {rows.map((row) => (
                <li
                  key={row.purchase_month}
                  className="flex flex-wrap justify-between gap-3"
                >
                  <span>{formatMonthLabel(row.purchase_month.slice(0, 7))}</span>
                  <span className="tabular-nums">{value(row)}</span>
                </li>
              ))}
            </ul>
          }
        />
      </ChartCard>
    </div>
  )
}
