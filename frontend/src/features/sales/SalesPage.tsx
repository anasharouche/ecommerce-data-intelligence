import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { CategorySalesResponse } from '@/api/contracts/types'
import type { EChartsCoreOption } from 'echarts/core'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import {
  categoriesQueryOptions,
  monthlySalesQueryOptions,
  overviewQueryOptions,
} from '@/api/query-options'
import { ChartCard } from '@/components/analytics/ChartCard'
import { DataTable } from '@/components/analytics/DataTable'
import { createAnalyticsColumnHelper } from '@/components/analytics/data-table-config'
import { EChart } from '@/components/analytics/EChart'
import { KpiCard } from '@/components/analytics/KpiCard'
import { LoadedRowsExport } from '@/components/analytics/LoadedRowsExport'
import {
  MonthRangeFilter,
  type AppliedMonthRange,
} from '@/components/analytics/MonthRangeFilter'
import { PaginationControls } from '@/components/analytics/PaginationControls'
import { SortControl, type SortDirection } from '@/components/analytics/SortControl'
import { PageHeader } from '@/components/PageHeader'
import { ScopeLabel } from '@/components/ScopeLabel'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { formatCompactAxisValue, toChartNumber } from '@/lib/chart'
import type { CsvColumn } from '@/lib/csv'
import { formatAnalyticsPercentage, formatBrl, formatMonthLabel } from '@/lib/format'

type CategoryRow = CategorySalesResponse['data'][number]
type CategorySort =
  | 'total_sales'
  | 'items_sold'
  | 'total_orders'
  | 'avg_item_price'
  | 'sales_rank'
  | 'category_name'

const LIMIT = 20
const SORT_OPTIONS = [
  { id: 'total_sales', label: 'Total sales' },
  { id: 'items_sold', label: 'Items sold' },
  { id: 'total_orders', label: 'Orders' },
  { id: 'avg_item_price', label: 'Average item price' },
  { id: 'sales_rank', label: 'Sales rank' },
  { id: 'category_name', label: 'Category name' },
] as const
const SORTABLE = SORT_OPTIONS.map((option) => option.id)
const columnHelper = createAnalyticsColumnHelper<CategoryRow>()
const columns = columnHelper.columns([
  columnHelper.accessor('category_name', { header: 'Category' }),
  columnHelper.accessor('items_sold', {
    header: 'Items sold',
    cell: ({ getValue }) => getValue().toLocaleString('en-US'),
  }),
  columnHelper.accessor('total_orders', {
    header: 'Orders',
    cell: ({ getValue }) => getValue().toLocaleString('en-US'),
  }),
  columnHelper.accessor('distinct_products', {
    header: 'Products',
    cell: ({ getValue }) => getValue().toLocaleString('en-US'),
  }),
  columnHelper.accessor('product_revenue', {
    header: 'Product revenue',
    cell: ({ getValue }) => formatBrl(getValue()),
  }),
  columnHelper.accessor('freight_revenue', {
    header: 'Freight',
    cell: ({ getValue }) => formatBrl(getValue()),
  }),
  columnHelper.accessor('total_sales', {
    header: 'Sales',
    cell: ({ getValue }) => formatBrl(getValue()),
  }),
  columnHelper.accessor('avg_item_price', {
    header: 'Average item price',
    cell: ({ getValue }) => formatBrl(getValue()),
  }),
  columnHelper.accessor('sales_share_pct', {
    header: 'Sales share',
    cell: ({ getValue }) => formatAnalyticsPercentage(getValue()),
  }),
  columnHelper.accessor('sales_rank', {
    header: 'Sales rank',
    cell: ({ getValue }) => getValue().toLocaleString('en-US'),
  }),
])
const csvColumns: readonly CsvColumn<CategoryRow>[] = [
  { header: 'category_name', value: (row) => row.category_name },
  { header: 'items_sold', value: (row) => row.items_sold, kind: 'number' },
  { header: 'total_orders', value: (row) => row.total_orders, kind: 'number' },
  {
    header: 'distinct_products',
    value: (row) => row.distinct_products,
    kind: 'number',
  },
  { header: 'product_revenue', value: (row) => row.product_revenue, kind: 'decimal' },
  { header: 'freight_revenue', value: (row) => row.freight_revenue, kind: 'decimal' },
  { header: 'total_sales', value: (row) => row.total_sales, kind: 'decimal' },
  { header: 'avg_item_price', value: (row) => row.avg_item_price, kind: 'decimal' },
  { header: 'sales_share_pct', value: (row) => row.sales_share_pct, kind: 'decimal' },
  { header: 'sales_rank', value: (row) => row.sales_rank, kind: 'number' },
]

const monthInput = (value: string | null) =>
  value?.match(/^\d{4}-\d{2}-01$/) ? value.slice(0, 7) : ''

export function SalesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [offset, setOffset] = useState(0)
  const [sortBy, setSortBy] = useState<CategorySort>('total_sales')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')
  const [terminalOffset, setTerminalOffset] = useState<number | null>(null)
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
  const topSales = useQuery(
    categoriesQueryOptions({
      limit: 10,
      offset: 0,
      sort_by: 'total_sales',
      sort_order: 'desc',
    }),
  )
  const topItems = useQuery(
    categoriesQueryOptions({
      limit: 10,
      offset: 0,
      sort_by: 'items_sold',
      sort_order: 'desc',
    }),
  )
  const categoryPage = useQuery({
    ...categoriesQueryOptions({
      limit: LIMIT,
      offset,
      sort_by: sortBy,
      sort_order: sortDirection,
    }),
    placeholderData: keepPreviousData,
  })

  const kpis = overview.data?.data.data
  const months = useMemo(() => monthly.data?.data.data ?? [], [monthly.data])
  const topSalesRows = useMemo(() => topSales.data?.data.data ?? [], [topSales.data])
  const topItemsRows = useMemo(() => topItems.data?.data.data ?? [], [topItems.data])
  const pageRows = useMemo(
    () => categoryPage.data?.data.data ?? [],
    [categoryPage.data],
  )

  useEffect(() => {
    if (
      !categoryPage.isPending &&
      !categoryPage.isPlaceholderData &&
      pageRows.length === 0 &&
      offset > 0
    ) {
      const timer = window.setTimeout(() => {
        setTerminalOffset(offset)
        setOffset(Math.max(0, offset - LIMIT))
      }, 0)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [categoryPage.isPending, categoryPage.isPlaceholderData, offset, pageRows.length])

  const setSort = (nextSort: string, direction: SortDirection) => {
    if (!SORTABLE.includes(nextSort as CategorySort)) return
    setSortBy(nextSort as CategorySort)
    setSortDirection(direction)
    setOffset(0)
    setTerminalOffset(null)
  }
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

  const monthLabels = months.map((row) => formatMonthLabel(row.sales_month.slice(0, 7)))
  const baseGrid = { left: 16, right: 16, top: 32, bottom: 48, containLabel: true }
  const salesOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    grid: baseGrid,
    xAxis: { type: 'category', data: monthLabels },
    yAxis: { type: 'value', name: 'BRL' },
    series: [
      {
        name: 'Sales',
        type: 'line',
        data: months.map((row) => toChartNumber(row.total_sales)),
        connectNulls: false,
      },
    ],
  }
  const orderOption: EChartsCoreOption = {
    baseOption: {
      tooltip: { trigger: 'axis' },
      legend: {},
      grid: baseGrid,
      xAxis: { type: 'category', data: monthLabels },
      yAxis: { type: 'value', name: 'Orders' },
      series: [
        { name: 'Orders', type: 'bar', data: months.map((row) => row.total_orders) },
        {
          name: 'Orders with items',
          type: 'bar',
          data: months.map((row) => row.orders_with_items),
        },
        {
          name: 'Delivered',
          type: 'bar',
          data: months.map((row) => row.delivered_orders),
        },
      ],
    },
    media: [
      {
        query: { maxWidth: 480 },
        option: {
          legend: { left: 'center', bottom: 0, itemGap: 8, itemWidth: 18 },
          grid: { left: 16, right: 16, top: 24, bottom: 88, containLabel: true },
          xAxis: { axisLabel: { hideOverlap: true } },
        },
      },
    ],
  }
  const compositionOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    legend: {},
    grid: baseGrid,
    xAxis: { type: 'category', data: monthLabels },
    yAxis: { type: 'value', name: 'BRL' },
    series: [
      {
        name: 'Product',
        type: 'bar',
        stack: 'sales',
        data: months.map((row) => toChartNumber(row.product_revenue)),
      },
      {
        name: 'Freight',
        type: 'bar',
        stack: 'sales',
        data: months.map((row) => toChartNumber(row.freight_revenue)),
      },
    ],
  }
  const growthOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    grid: baseGrid,
    xAxis: { type: 'category', data: monthLabels },
    yAxis: { type: 'value', name: '%' },
    series: [
      {
        name: 'Monthly growth',
        type: 'line',
        connectNulls: false,
        data: months.map((row) =>
          row.sales_growth_pct === null ? null : toChartNumber(row.sales_growth_pct),
        ),
      },
    ],
  }
  const rankOption = (
    rows: readonly CategoryRow[],
    unit: 'BRL' | 'Items',
  ): EChartsCoreOption => ({
    baseOption: {
      tooltip: { trigger: 'axis' },
      grid: { left: 16, right: 16, top: 16, bottom: 16, containLabel: true },
      xAxis: {
        type: 'value',
        name: unit,
        splitNumber: 4,
        axisLabel: { formatter: formatCompactAxisValue, hideOverlap: true },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: rows.map((row) => row.category_name),
      },
      series: [
        {
          name: unit === 'BRL' ? 'Sales' : 'Items sold',
          type: 'bar',
          data: rows.map((row) =>
            unit === 'BRL' ? toChartNumber(row.total_sales) : row.items_sold,
          ),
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
  })

  return (
    <>
      <PageHeader
        title="Sales & Products"
        subtitle="Global sales context, purchase-month evolution, and independently server-ranked categories."
        scope="All-time sales · filtered purchase months · paged global categories"
      />
      <section
        aria-label="Global sales key performance indicators"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
      >
        <KpiCard
          label="Total Sales"
          value={kpis ? formatBrl(kpis.total_sales) : null}
          scope="All time"
          description="Item prices plus freight."
          loading={overview.isPending}
          error={overview.error}
          stale={Boolean(overview.error && kpis)}
          onRetry={() => void overview.refetch()}
        />
        <KpiCard
          label="Product Revenue"
          value={kpis ? formatBrl(kpis.total_product_revenue) : null}
          scope="All time"
          loading={overview.isPending}
          error={overview.error}
          stale={Boolean(overview.error && kpis)}
          onRetry={() => void overview.refetch()}
        />
        <KpiCard
          label="Freight"
          value={kpis ? formatBrl(kpis.total_freight) : null}
          scope="All time"
          loading={overview.isPending}
          error={overview.error}
          stale={Boolean(overview.error && kpis)}
          onRetry={() => void overview.refetch()}
        />
        <KpiCard
          label="Orders"
          value={kpis ? kpis.total_orders.toLocaleString('en-US') : null}
          scope="All time"
          loading={overview.isPending}
          error={overview.error}
          stale={Boolean(overview.error && kpis)}
          onRetry={() => void overview.refetch()}
        />
        <KpiCard
          label="Average Order Value"
          value={kpis ? formatBrl(kpis.avg_order_value) : null}
          scope="All time"
          loading={overview.isPending}
          error={overview.error}
          stale={Boolean(overview.error && kpis)}
          onRetry={() => void overview.refetch()}
        />
      </section>
      <Card className="mt-4">
        <CardHeader>
          <ScopeLabel>All time · separate measure</ScopeLabel>
          <CardTitle>
            <h2>Payments</h2>
          </CardTitle>
          <CardDescription>Payment totals are not presented as sales.</CardDescription>
        </CardHeader>
        <CardContent className="text-2xl font-semibold tabular-nums">
          {kpis ? formatBrl(kpis.total_payments) : 'Not available'}
        </CardContent>
      </Card>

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
          Refresh monthly data
        </Button>
      </div>
      <section
        aria-label="Monthly sales analysis"
        className="mt-6 grid gap-6 xl:grid-cols-2"
      >
        <SalesChart
          title="Monthly Sales"
          description="Total sales by purchase month."
          option={salesOption}
          months={months}
          values={months.map((row) => formatBrl(row.total_sales))}
          query={monthly}
        />
        <SalesChart
          title="Monthly Orders"
          description="Orders, orders with items, and delivered orders are grouped, not stacked."
          option={orderOption}
          months={months}
          values={months.map(
            (row) =>
              `${row.total_orders} total; ${row.orders_with_items} with items; ${row.delivered_orders} delivered`,
          )}
          query={monthly}
        />
        <SalesChart
          title="Revenue Composition"
          description="Product revenue and freight are components of total sales."
          option={compositionOption}
          months={months}
          values={months.map(
            (row) =>
              `${formatBrl(row.product_revenue)} product; ${formatBrl(row.freight_revenue)} freight`,
          )}
          query={monthly}
        />
        <SalesChart
          title="Sales Growth"
          description="Month-over-month change; unavailable periods remain gaps, not zero."
          option={growthOption}
          months={months}
          values={months.map((row) => formatAnalyticsPercentage(row.sales_growth_pct))}
          query={monthly}
        />
      </section>

      <section
        aria-label="Independent category rankings"
        className="mt-6 grid gap-6 xl:grid-cols-2"
      >
        <Ranking
          title="Top Categories by Sales"
          description="Global server ranking; remainder not shown."
          rows={topSalesRows}
          query={topSales}
          option={rankOption(topSalesRows, 'BRL')}
          value={(row) => formatBrl(row.total_sales)}
        />
        <Ranking
          title="Top Categories by Items"
          description="Independent global ranking by items sold."
          rows={topItemsRows}
          query={topItems}
          option={rankOption(topItemsRows, 'Items')}
          value={(row) => row.items_sold.toLocaleString('en-US')}
        />
      </section>

      <Card className="mt-6">
        <CardHeader>
          <ScopeLabel>All time · loaded rows only</ScopeLabel>
          <CardTitle>
            <h2>Category Detail</h2>
          </CardTitle>
          <CardDescription>
            Server-side sorting and pagination; no total row count is inferred.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SortControl
              options={SORT_OPTIONS}
              sortBy={sortBy}
              direction={sortDirection}
              onChange={setSort}
            />
            <LoadedRowsExport
              filename={`categories-${offset + 1}-${offset + pageRows.length}.csv`}
              rows={pageRows}
              columns={csvColumns}
            />
          </div>
          {categoryPage.isFetching && categoryPage.data ? (
            <p role="status" className="text-xs text-muted-foreground">
              Updating loaded category rows…
            </p>
          ) : null}
          <DataTable
            caption="Category sales details"
            data={pageRows}
            columns={columns}
            getRowId={(row) => row.category_name}
            sortBy={sortBy}
            sortDirection={sortDirection}
            sortableColumnIds={SORTABLE}
            onSortChange={setSort}
            loading={categoryPage.isPending}
            error={categoryPage.error}
            stale={Boolean(categoryPage.error && categoryPage.data)}
            onRetry={() => void categoryPage.refetch()}
            emptyTitle="No categories on this page"
          />
          <PaginationControls
            offset={offset}
            limit={LIMIT}
            returnedRowCount={pageRows.length}
            nextDisabled={terminalOffset !== null && offset + LIMIT >= terminalOffset}
            onPrevious={() => setOffset((current) => Math.max(0, current - LIMIT))}
            onNext={() => setOffset((current) => current + LIMIT)}
          />
        </CardContent>
      </Card>
    </>
  )
}

type QueryState = {
  isPending: boolean
  isFetching: boolean
  error: unknown
  data: unknown
  refetch: () => Promise<unknown>
}
function SalesChart({
  title,
  description,
  option,
  months,
  values,
  query,
}: {
  title: string
  description: string
  option: EChartsCoreOption
  months: readonly { sales_month: string }[]
  values: readonly string[]
  query: QueryState
}) {
  return (
    <ChartCard
      title={title}
      description={description}
      scope="Filtered purchase months"
      loading={query.isPending}
      empty={months.length === 0}
      error={query.error}
      stale={Boolean(query.error && query.data)}
      requestRetry={() => void query.refetch()}
    >
      {query.isFetching && query.data ? (
        <p role="status" className="mb-2 text-xs text-muted-foreground">
          Updating monthly data…
        </p>
      ) : null}
      <EChart
        option={option}
        description={`${title}; exact monthly values are available below.`}
        alternative={
          <ul className="space-y-1">
            {months.map((row, index) => (
              <li key={row.sales_month} className="flex justify-between gap-3">
                <span>{formatMonthLabel(row.sales_month.slice(0, 7))}</span>
                <span className="tabular-nums">{values[index]}</span>
              </li>
            ))}
          </ul>
        }
      />
    </ChartCard>
  )
}

function Ranking({
  title,
  description,
  rows,
  query,
  option,
  value,
}: {
  title: string
  description: string
  rows: readonly CategoryRow[]
  query: QueryState
  option: EChartsCoreOption
  value: (row: CategoryRow) => string
}) {
  return (
    <ChartCard
      title={title}
      description={description}
      scope="All time · top 10"
      loading={query.isPending}
      empty={rows.length === 0}
      error={query.error}
      stale={Boolean(query.error && query.data)}
      requestRetry={() => void query.refetch()}
    >
      <EChart
        option={option}
        description={`${title}; exact loaded values are available below.`}
        alternative={
          <ol className="space-y-1">
            {rows.map((row) => (
              <li key={row.category_name} className="flex justify-between gap-3">
                <span>{row.category_name}</span>
                <span className="tabular-nums">{value(row)}</span>
              </li>
            ))}
          </ol>
        }
      />
    </ChartCard>
  )
}
