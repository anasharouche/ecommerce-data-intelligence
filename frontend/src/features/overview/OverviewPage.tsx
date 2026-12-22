import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { EChartsCoreOption } from 'echarts/core'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'

import {
  categoriesQueryOptions,
  monthlySalesQueryOptions,
  overviewQueryOptions,
} from '@/api/query-options'
import { ChartCard } from '@/components/analytics/ChartCard'
import { EChart } from '@/components/analytics/EChart'
import { KpiCard } from '@/components/analytics/KpiCard'
import {
  MonthRangeFilter,
  type AppliedMonthRange,
} from '@/components/analytics/MonthRangeFilter'
import { PageHeader } from '@/components/PageHeader'
import { ScopeLabel } from '@/components/ScopeLabel'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatCompactAxisValue, toChartNumber } from '@/lib/chart'
import {
  formatAnalyticsPercentage,
  formatBrl,
  formatMetric,
  formatMonthLabel,
} from '@/lib/format'

const monthInput = (value: string | null) =>
  value?.match(/^\d{4}-\d{2}-01$/) ? value.slice(0, 7) : ''

function ExactDataTable({
  caption,
  rows,
}: {
  caption: string
  rows: readonly { label: string; value: string }[]
}) {
  return (
    <table className="w-full text-left text-sm tabular-nums">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col" className="py-1 pr-3">
            Label
          </th>
          <th scope="col" className="py-1 text-right">
            Value
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row" className="py-1 pr-3 font-normal">
              {row.label}
            </th>
            <td className="py-1 text-right">{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function OverviewPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const startDate = searchParams.get('start') ?? undefined
  const endDate = searchParams.get('end') ?? undefined
  const monthlyParams = useMemo(
    () => ({
      ...(startDate ? { start_date: startDate } : {}),
      ...(endDate ? { end_date: endDate } : {}),
    }),
    [startDate, endDate],
  )
  const overview = useQuery(overviewQueryOptions())
  const monthly = useQuery({
    ...monthlySalesQueryOptions(monthlyParams),
    placeholderData: keepPreviousData,
  })
  const categories = useQuery(
    categoriesQueryOptions({
      limit: 10,
      offset: 0,
      sort_by: 'total_sales',
      sort_order: 'desc',
    }),
  )
  const kpis = overview.data?.data.data
  const monthlyRows = useMemo(() => monthly.data?.data.data ?? [], [monthly.data])
  const categoryRows = useMemo(
    () => categories.data?.data.data ?? [],
    [categories.data],
  )

  const monthlyOption = useMemo<EChartsCoreOption>(
    () => ({
      tooltip: { trigger: 'axis' },
      grid: { left: 16, right: 16, top: 24, bottom: 48, containLabel: true },
      xAxis: {
        type: 'category',
        data: monthlyRows.map((row) => formatMonthLabel(row.sales_month.slice(0, 7))),
        axisLabel: { rotate: monthlyRows.length > 12 ? 45 : 0 },
      },
      yAxis: { type: 'value', name: 'BRL' },
      series: [
        {
          name: 'Sales',
          type: 'line',
          connectNulls: false,
          data: monthlyRows.map((row) => toChartNumber(row.total_sales)),
        },
      ],
    }),
    [monthlyRows],
  )
  const categoryOption = useMemo<EChartsCoreOption>(
    () => ({
      baseOption: {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        grid: { left: 16, right: 16, top: 16, bottom: 16, containLabel: true },
        xAxis: {
          type: 'value',
          name: 'BRL',
          splitNumber: 4,
          axisLabel: { formatter: formatCompactAxisValue, hideOverlap: true },
        },
        yAxis: {
          type: 'category',
          inverse: true,
          data: categoryRows.map((row) => row.category_name),
        },
        series: [
          {
            name: 'Sales',
            type: 'bar',
            data: categoryRows.map((row) => toChartNumber(row.total_sales)),
          },
        ],
      },
      media: [
        {
          query: { maxWidth: 480 },
          option: {
            grid: { left: 8, right: 24, top: 16, bottom: 32, containLabel: true },
            xAxis: {
              splitNumber: 3,
              nameGap: 8,
              axisLabel: { formatter: formatCompactAxisValue, hideOverlap: true },
            },
          },
        },
      ],
    }),
    [categoryRows],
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
  const overviewStale = Boolean(overview.error && kpis)

  return (
    <>
      <PageHeader
        title="Executive Overview"
        subtitle="Validated global commerce indicators with independently scoped monthly sales and category ranking."
        scope="Global KPIs; independent monthly and category scopes"
      />
      <section
        aria-label="Global key performance indicators"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
      >
        <KpiCard
          label="Total Sales"
          value={kpis ? formatBrl(kpis.total_sales) : null}
          scope="All time"
          description="Item prices plus freight; not accounting revenue."
          loading={overview.isPending}
          error={overview.error}
          stale={overviewStale}
          onRetry={() => void overview.refetch()}
        />
        <KpiCard
          label="Total Orders"
          value={kpis ? kpis.total_orders.toLocaleString('en-US') : null}
          scope="All time"
          loading={overview.isPending}
          error={overview.error}
          stale={overviewStale}
          onRetry={() => void overview.refetch()}
        />
        <KpiCard
          label="Average Order Value"
          value={kpis ? formatBrl(kpis.avg_order_value) : null}
          scope="All time"
          description="Orders containing items."
          loading={overview.isPending}
          error={overview.error}
          stale={overviewStale}
          onRetry={() => void overview.refetch()}
        />
        <KpiCard
          label="Delivery Delay Rate"
          value={kpis ? formatAnalyticsPercentage(kpis.delay_rate) : null}
          scope="All time"
          description="Evaluated orders only."
          loading={overview.isPending}
          error={overview.error}
          stale={overviewStale}
          onRetry={() => void overview.refetch()}
        />
        <KpiCard
          label="Customer Satisfaction"
          value={kpis ? formatAnalyticsPercentage(kpis.satisfaction_rate) : null}
          scope="All time"
          description="Individual reviews scored 4 or 5."
          loading={overview.isPending}
          error={overview.error}
          stale={overviewStale}
          onRetry={() => void overview.refetch()}
        />
      </section>
      <section
        aria-label="Overview charts"
        className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]"
      >
        <ChartCard
          title="Monthly Sales"
          description="Sales by purchase month. This filter does not change global KPIs or categories."
          scope="Filtered purchase months"
          controls={
            <MonthRangeFilter
              value={{
                start: monthInput(startDate ?? null),
                end: monthInput(endDate ?? null),
              }}
              onApply={applyRange}
              onReset={resetRange}
            />
          }
          loading={monthly.isPending}
          empty={monthlyRows.length === 0}
          error={monthly.error}
          stale={Boolean(monthly.error && monthly.data)}
          requestRetry={() => void monthly.refetch()}
        >
          {monthly.isFetching && monthly.data ? (
            <p className="mb-2 text-xs text-muted-foreground" role="status">
              Updating monthly sales…
            </p>
          ) : null}
          <EChart
            option={monthlyOption}
            description="Line chart of monthly sales in Brazilian reais; exact values are available below."
            alternative={
              <ExactDataTable
                caption="Monthly sales data"
                rows={monthlyRows.map((row) => ({
                  label: formatMonthLabel(row.sales_month.slice(0, 7)),
                  value: formatBrl(row.total_sales),
                }))}
              />
            }
          />
        </ChartCard>
        <ChartCard
          title="Top 10 Categories"
          description="Global server-ranked categories. The remainder is not shown."
          scope="All time · top 10 by sales"
          loading={categories.isPending}
          empty={categoryRows.length === 0}
          error={categories.error}
          stale={Boolean(categories.error && categories.data)}
          requestRetry={() => void categories.refetch()}
        >
          <EChart
            option={categoryOption}
            description="Horizontal bars rank up to ten categories by global sales; exact values are available below."
            alternative={
              <ExactDataTable
                caption="Top category sales"
                rows={categoryRows.map((row) => ({
                  label: row.category_name,
                  value: `${formatBrl(row.total_sales)} (${formatAnalyticsPercentage(row.sales_share_pct)})`,
                }))}
              />
            }
          />
        </ChartCard>
      </section>
      <section
        aria-label="Global delivery and customer summaries"
        className="mt-6 grid gap-6 md:grid-cols-2"
      >
        <Card>
          <CardHeader>
            <ScopeLabel>All time</ScopeLabel>
            <CardTitle>
              <h2>Delivery Summary</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 tabular-nums">
              <Summary
                label="Delivered orders"
                value={
                  kpis ? kpis.delivered_orders.toLocaleString('en-US') : 'Not available'
                }
              />
              <Summary
                label="Delayed orders"
                value={
                  kpis ? kpis.delayed_orders.toLocaleString('en-US') : 'Not available'
                }
              />
              <Summary
                label="Delay rate"
                value={
                  kpis ? formatAnalyticsPercentage(kpis.delay_rate) : 'Not available'
                }
              />
              <Summary
                label="Average delivery"
                value={
                  kpis
                    ? `${formatMetric(kpis.avg_delivery_days)} days`
                    : 'Not available'
                }
              />
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <ScopeLabel>All time</ScopeLabel>
            <CardTitle>
              <h2>Customer Summary</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 tabular-nums">
              <Summary
                label="Reviews"
                value={
                  kpis ? kpis.total_reviews.toLocaleString('en-US') : 'Not available'
                }
              />
              <Summary
                label="Average score"
                value={
                  kpis ? `${formatMetric(kpis.avg_review_score)} / 5` : 'Not available'
                }
              />
              <Summary
                label="Satisfaction rate"
                value={
                  kpis
                    ? formatAnalyticsPercentage(kpis.satisfaction_rate)
                    : 'Not available'
                }
              />
            </dl>
          </CardContent>
        </Card>
      </section>
    </>
  )
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold">{value}</dd>
    </div>
  )
}
