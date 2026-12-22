import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { SellerPerformanceResponse } from '@/api/contracts/types'
import type { EChartsCoreOption } from 'echarts/core'
import { useEffect, useMemo, useState } from 'react'

import { sellersQueryOptions } from '@/api/query-options'
import { ChartCard } from '@/components/analytics/ChartCard'
import { DataTable } from '@/components/analytics/DataTable'
import { createAnalyticsColumnHelper } from '@/components/analytics/data-table-config'
import { EChart } from '@/components/analytics/EChart'
import { KpiCard } from '@/components/analytics/KpiCard'
import { LoadedRowsExport } from '@/components/analytics/LoadedRowsExport'
import { PaginationControls } from '@/components/analytics/PaginationControls'
import { SortControl, type SortDirection } from '@/components/analytics/SortControl'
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
import {
  abbreviateChartIdentifier,
  formatCompactAxisValue,
  toChartNumber,
} from '@/lib/chart'
import type { CsvColumn } from '@/lib/csv'
import { formatAnalyticsPercentage, formatBrl } from '@/lib/format'

type SellerRow = SellerPerformanceResponse['data'][number]
type SellerSort =
  | 'total_sales'
  | 'items_sold'
  | 'total_orders'
  | 'avg_order_value'
  | 'delay_rate'
  | 'sales_rank'
  | 'seller_id'

const LIMIT = 20
const SORT_OPTIONS = [
  { id: 'total_sales', label: 'Total sales' },
  { id: 'items_sold', label: 'Items sold' },
  { id: 'total_orders', label: 'Orders' },
  { id: 'avg_order_value', label: 'Average order value' },
  { id: 'delay_rate', label: 'Delay rate' },
  { id: 'sales_rank', label: 'Sales rank' },
  { id: 'seller_id', label: 'Seller ID' },
] as const
const SORTABLE = SORT_OPTIONS.map((option) => option.id)

const columnHelper = createAnalyticsColumnHelper<SellerRow>()
const columns = columnHelper.columns([
  columnHelper.accessor('seller_id', { header: 'Seller ID' }),
  columnHelper.accessor('seller_city', { header: 'City' }),
  columnHelper.accessor('seller_state', { header: 'State' }),
  columnHelper.accessor('total_orders', {
    header: 'Orders',
    cell: ({ getValue }) => getValue().toLocaleString('en-US'),
  }),
  columnHelper.accessor('items_sold', {
    header: 'Items sold',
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
  columnHelper.accessor('avg_order_value', {
    header: 'Average order value',
    cell: ({ getValue }) => formatBrl(getValue()),
  }),
  columnHelper.accessor('delivered_orders', {
    header: 'Delivered orders',
    cell: ({ getValue }) => getValue().toLocaleString('en-US'),
  }),
  columnHelper.accessor('evaluated_orders', {
    header: 'Evaluated orders',
    cell: ({ getValue }) => getValue().toLocaleString('en-US'),
  }),
  columnHelper.accessor('delayed_orders', {
    header: 'Delayed orders',
    cell: ({ getValue }) => getValue().toLocaleString('en-US'),
  }),
  columnHelper.accessor('delay_rate', {
    header: 'Delay rate',
    cell: ({ getValue }) => formatAnalyticsPercentage(getValue()),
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

const csvColumns: readonly CsvColumn<SellerRow>[] = [
  { header: 'seller_id', value: (row) => row.seller_id },
  { header: 'seller_city', value: (row) => row.seller_city },
  { header: 'seller_state', value: (row) => row.seller_state },
  { header: 'total_orders', value: (row) => row.total_orders, kind: 'number' },
  { header: 'items_sold', value: (row) => row.items_sold, kind: 'number' },
  { header: 'product_revenue', value: (row) => row.product_revenue, kind: 'decimal' },
  { header: 'freight_revenue', value: (row) => row.freight_revenue, kind: 'decimal' },
  { header: 'total_sales', value: (row) => row.total_sales, kind: 'decimal' },
  { header: 'avg_order_value', value: (row) => row.avg_order_value, kind: 'decimal' },
  { header: 'delivered_orders', value: (row) => row.delivered_orders, kind: 'number' },
  { header: 'evaluated_orders', value: (row) => row.evaluated_orders, kind: 'number' },
  { header: 'delayed_orders', value: (row) => row.delayed_orders, kind: 'number' },
  { header: 'delay_rate', value: (row) => row.delay_rate, kind: 'decimal' },
  { header: 'sales_share_pct', value: (row) => row.sales_share_pct, kind: 'decimal' },
  { header: 'sales_rank', value: (row) => row.sales_rank, kind: 'number' },
]

export function SellersPage() {
  const [offset, setOffset] = useState(0)
  const [sortBy, setSortBy] = useState<SellerSort>('total_sales')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')
  const [terminalOffset, setTerminalOffset] = useState<number | null>(null)
  const [search, setSearch] = useState('')

  const ranking = useQuery(
    sellersQueryOptions({
      limit: 10,
      offset: 0,
      sort_by: 'total_sales',
      sort_order: 'desc',
    }),
  )
  const sellerPage = useQuery({
    ...sellersQueryOptions({
      limit: LIMIT,
      offset,
      sort_by: sortBy,
      sort_order: sortDirection,
    }),
    placeholderData: keepPreviousData,
  })

  const rankingRows = useMemo(() => ranking.data?.data.data ?? [], [ranking.data])
  const pageRows = useMemo(() => sellerPage.data?.data.data ?? [], [sellerPage.data])
  const normalizedSearch = search.trim().toLocaleLowerCase('en-US')
  const visibleRows = useMemo(
    () =>
      normalizedSearch
        ? pageRows.filter((row) =>
            [row.seller_id, row.seller_city, row.seller_state].some((value) =>
              value.toLocaleLowerCase('en-US').includes(normalizedSearch),
            ),
          )
        : pageRows,
    [normalizedSearch, pageRows],
  )
  const topSeller = rankingRows[0]

  useEffect(() => {
    if (
      !sellerPage.isPending &&
      !sellerPage.isPlaceholderData &&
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
  }, [offset, pageRows.length, sellerPage.isPending, sellerPage.isPlaceholderData])

  const setSort = (nextSort: string, direction: SortDirection) => {
    if (!SORTABLE.includes(nextSort as SellerSort)) return
    setSortBy(nextSort as SellerSort)
    setSortDirection(direction)
    setOffset(0)
    setTerminalOffset(null)
  }

  const rankingOption: EChartsCoreOption = {
    baseOption: {
      tooltip: { trigger: 'axis' },
      grid: { left: 16, right: 32, top: 16, bottom: 16, containLabel: true },
      xAxis: {
        type: 'value',
        name: 'BRL',
        axisLabel: { formatter: formatCompactAxisValue },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: rankingRows.map((row) => row.seller_id),
      },
      series: [
        {
          name: 'Sales',
          type: 'bar',
          data: rankingRows.map((row) => toChartNumber(row.total_sales)),
        },
      ],
    },
    media: [
      {
        query: { maxWidth: 480 },
        option: {
          grid: { left: 8, right: 24, top: 16, bottom: 24, containLabel: true },
          xAxis: {
            splitNumber: 3,
            nameGap: 8,
            axisLabel: { formatter: formatCompactAxisValue, hideOverlap: true },
          },
          yAxis: {
            axisLabel: {
              formatter: abbreviateChartIdentifier,
              width: 82,
              overflow: 'truncate',
            },
          },
        },
      },
    ],
  }

  return (
    <>
      <PageHeader
        title="Seller Analytics"
        subtitle="All-time seller performance with an independent server ranking and paged detail."
        scope="All-time top 10 · paged seller rows"
      />

      <section aria-label="Top seller analysis" className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="Top 10 Sellers by Sales"
          description="Global server ranking by total sales; sellers outside the top 10 are not shown."
          scope="All time · top 10"
          loading={ranking.isPending}
          empty={rankingRows.length === 0}
          error={ranking.error}
          stale={Boolean(ranking.error && ranking.data)}
          requestRetry={() => void ranking.refetch()}
        >
          <EChart
            option={rankingOption}
            description="Top 10 sellers ranked by all-time total sales; exact loaded values follow."
            alternative={
              <ol className="space-y-1">
                {rankingRows.map((row) => (
                  <li key={row.seller_id} className="flex justify-between gap-3">
                    <span className="break-all">{row.seller_id}</span>
                    <span className="tabular-nums">{formatBrl(row.total_sales)}</span>
                  </li>
                ))}
              </ol>
            }
          />
        </ChartCard>

        <Card>
          <CardHeader>
            <ScopeLabel>Top-ranked seller only</ScopeLabel>
            <CardTitle>
              <h2>Top Seller Summary</h2>
            </CardTitle>
            <CardDescription>
              Attributes of the first seller in the total-sales ranking, not global
              seller KPIs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {ranking.isPending || ranking.error || !topSeller ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <KpiCard
                  label="Seller"
                  value={topSeller?.seller_id ?? null}
                  scope="Top-ranked seller"
                  loading={ranking.isPending}
                  error={ranking.error}
                  stale={Boolean(ranking.error && topSeller)}
                  onRetry={() => void ranking.refetch()}
                />
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <KpiCard
                  label="Seller"
                  value={topSeller.seller_id}
                  scope="Top-ranked seller"
                />
                <KpiCard
                  label="Location"
                  value={`${topSeller.seller_city}, ${topSeller.seller_state}`}
                  scope="Top-ranked seller"
                />
                <KpiCard
                  label="Sales"
                  value={formatBrl(topSeller.total_sales)}
                  scope="Top-ranked seller"
                />
                <KpiCard
                  label="Items sold"
                  value={topSeller.items_sold.toLocaleString('en-US')}
                  scope="Top-ranked seller"
                />
                <KpiCard
                  label="Seller orders"
                  value={topSeller.total_orders.toLocaleString('en-US')}
                  scope="Top-ranked seller"
                  description="Seller-level count; not unique global orders."
                />
                <KpiCard
                  label="Delay rate"
                  value={formatAnalyticsPercentage(topSeller.delay_rate)}
                  scope="Top-ranked seller"
                />
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <Card className="mt-6">
        <CardHeader>
          <ScopeLabel>All time · loaded page only</ScopeLabel>
          <CardTitle>
            <h2>Seller Detail</h2>
          </CardTitle>
          <CardDescription>
            Server-side sorting and offset pagination. Search and export apply only to
            the loaded page.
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
            <label className="grid min-w-56 gap-1 text-xs font-medium">
              Search loaded rows
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-8 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="Seller ID, city, or state"
              />
            </label>
            <LoadedRowsExport
              filename={`sellers-${offset + 1}-${offset + visibleRows.length}.csv`}
              rows={visibleRows}
              columns={csvColumns}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => void sellerPage.refetch()}
            >
              Refresh loaded rows
            </Button>
          </div>
          {sellerPage.isFetching && sellerPage.data ? (
            <p role="status" className="text-xs text-muted-foreground">
              Updating loaded seller rows…
            </p>
          ) : null}
          {normalizedSearch ? (
            <p role="status" className="text-sm text-muted-foreground">
              {visibleRows.length.toLocaleString('en-US')} matching loaded row(s)
            </p>
          ) : null}
          <DataTable
            caption="Seller performance details"
            data={visibleRows}
            columns={columns}
            getRowId={(row) => row.seller_id}
            sortBy={sortBy}
            sortDirection={sortDirection}
            sortableColumnIds={SORTABLE}
            onSortChange={setSort}
            loading={sellerPage.isPending}
            error={sellerPage.error}
            stale={Boolean(sellerPage.error && sellerPage.data)}
            onRetry={() => void sellerPage.refetch()}
            emptyTitle={
              normalizedSearch ? 'No loaded sellers match' : 'No sellers on this page'
            }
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
