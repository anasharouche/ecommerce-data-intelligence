import { useTable, type RowData } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'

import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton'
import { Button } from '@/components/ui/button'
import { cn } from 'cn'

import type { SortDirection } from './SortControl'
import { analyticsTableFeatures, type AnalyticsColumnDef } from './data-table-config'

interface DataTableProps<Row extends RowData> {
  caption: string
  data: readonly Row[]
  columns: readonly AnalyticsColumnDef<Row>[]
  getRowId: (row: Row) => string
  sortBy?: string
  sortDirection?: SortDirection
  sortableColumnIds?: readonly string[]
  onSortChange?: (columnId: string, direction: SortDirection) => void
  loading?: boolean
  error?: unknown
  onRetry?: () => void
  stale?: boolean
  emptyTitle?: string
}

export function DataTable<Row extends RowData>({
  caption,
  data,
  columns,
  getRowId,
  sortBy,
  sortDirection = 'asc',
  sortableColumnIds = [],
  onSortChange,
  loading = false,
  error,
  onRetry,
  stale = false,
  emptyTitle,
}: DataTableProps<Row>) {
  const table = useTable({
    features: analyticsTableFeatures,
    columns: [...columns],
    data: [...data],
    getRowId,
  })

  if (error && !stale) return <ErrorState error={error} onRetry={onRetry} />
  if (loading) return <LoadingSkeleton label={`Loading ${caption}`} lines={6} />
  if (data.length === 0) {
    return emptyTitle ? <EmptyState title={emptyTitle} /> : <EmptyState />
  }

  return (
    <div className="space-y-3">
      {error ? <ErrorState error={error} onRetry={onRetry} stale /> : null}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-max border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-muted/70 text-left">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const sortable =
                    sortableColumnIds.includes(header.column.id) &&
                    Boolean(onSortChange)
                  const active = sortBy === header.column.id
                  const nextDirection: SortDirection =
                    active && sortDirection === 'asc' ? 'desc' : 'asc'
                  const ariaSort = active
                    ? sortDirection === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      className="border-b px-3 py-2 font-semibold"
                      aria-sort={sortable ? ariaSort : undefined}
                    >
                      {header.isPlaceholder ? null : sortable ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="-ml-2"
                          onClick={() =>
                            onSortChange?.(header.column.id, nextDirection)
                          }
                        >
                          <table.FlexRender header={header} />
                          {active ? (
                            sortDirection === 'asc' ? (
                              <ArrowUp aria-hidden="true" />
                            ) : (
                              <ArrowDown aria-hidden="true" />
                            )
                          ) : (
                            <ArrowUpDown aria-hidden="true" />
                          )}
                        </Button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                className="odd:bg-background even:bg-muted/30 hover:bg-accent/40"
              >
                {row.getAllCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={cn('border-b px-3 py-2 align-top last:border-r-0')}
                  >
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
