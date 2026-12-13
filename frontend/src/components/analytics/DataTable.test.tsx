import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DataTable } from './DataTable'
import { createAnalyticsColumnHelper } from './data-table-config'

interface Row {
  id: string
  category: string
  amount: string | null
}

const helper = createAnalyticsColumnHelper<Row>()
const columns = helper.columns([
  helper.accessor('category', { header: 'Category' }),
  helper.accessor('amount', {
    header: 'Amount',
    cell: ({ getValue }) => getValue() ?? 'Not available',
  }),
])

describe('DataTable', () => {
  it('renders semantic rows without losing zero, negative, or null values', () => {
    render(
      <DataTable
        caption="Category values"
        data={[
          { id: 'a', category: 'A', amount: '0' },
          { id: 'b', category: 'B', amount: '-2.50' },
          { id: 'c', category: 'C', amount: null },
        ]}
        columns={columns}
        getRowId={(row) => row.id}
      />,
    )
    expect(screen.getByRole('table', { name: 'Category values' })).toBeInTheDocument()
    expect(screen.getByText('0')).toBeInTheDocument()
    expect(screen.getByText('-2.50')).toBeInTheDocument()
    expect(screen.getByText('Not available')).toBeInTheDocument()
  })

  it('delegates server-side sort changes and exposes aria-sort', async () => {
    const onSortChange = vi.fn()
    render(
      <DataTable
        caption="Sorted values"
        data={[{ id: 'a', category: 'A', amount: '1' }]}
        columns={columns}
        getRowId={(row) => row.id}
        sortableColumnIds={['amount']}
        sortBy="amount"
        sortDirection="desc"
        onSortChange={onSortChange}
      />,
    )
    expect(screen.getByRole('columnheader', { name: /Amount/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
    await userEvent.click(screen.getByRole('button', { name: /Amount/ }))
    expect(onSortChange).toHaveBeenCalledWith('amount', 'asc')
  })

  it('uses explicit loading and empty states', () => {
    const { rerender } = render(
      <DataTable
        caption="Loading table"
        data={[]}
        columns={columns}
        getRowId={(row) => row.id}
        loading
      />,
    )
    expect(
      screen.getByRole('status', { name: 'Loading Loading table' }),
    ).toBeInTheDocument()
    rerender(
      <DataTable
        caption="Empty table"
        data={[]}
        columns={columns}
        getRowId={(row) => row.id}
        emptyTitle="No categories"
      />,
    )
    expect(screen.getByText('No categories')).toBeInTheDocument()
  })
})
