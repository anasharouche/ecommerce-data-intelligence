import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ApiClientError } from '@/api/client/errors'
import { ChartCard } from '@/components/analytics/ChartCard'
import { KpiCard } from '@/components/analytics/KpiCard'
import { LoadedRowsExport } from '@/components/analytics/LoadedRowsExport'
import { MonthRangeFilter } from '@/components/analytics/MonthRangeFilter'
import { PaginationControls } from '@/components/analytics/PaginationControls'
import { SortControl } from '@/components/analytics/SortControl'
import { ErrorState } from '@/components/feedback/ErrorState'

describe('analytics presentation controls', () => {
  it('keeps exact KPI values available when a compact display is used', () => {
    render(
      <KpiCard
        label="Total sales"
        value="R$ 15,843,553.24"
        compactDisplay="R$ 15.84M"
        scope="All validated orders"
      />,
    )
    expect(screen.getByText('R$ 15.84M')).toHaveAttribute('title', 'R$ 15,843,553.24')
    expect(screen.getByText(/Exact value: R\$ 15,843,553.24/)).toBeInTheDocument()
  })

  it('keeps very large exact amounts and optional units as display strings', () => {
    render(
      <KpiCard
        label="Exact amount"
        value="R$ 999,999,999,999,999,999.99"
        unit="BRL"
        scope="Synthetic test data"
      />,
    )
    expect(screen.getByText(/R\$ 999,999,999,999,999,999.99/)).toBeInTheDocument()
    expect(screen.getByText('BRL')).toBeInTheDocument()
  })

  it('distinguishes null from legitimate zero and negative KPI values', () => {
    const { rerender } = render(
      <KpiCard label="Orders" value="0" scope="Current scope" />,
    )
    expect(screen.getByText('0')).toBeInTheDocument()
    rerender(<KpiCard label="Orders" value="-2" scope="Current scope" />)
    expect(screen.getByText('-2')).toBeInTheDocument()
    rerender(<KpiCard label="Orders" value={null} scope="Current scope" />)
    expect(screen.getByText('Not available')).toBeInTheDocument()
  })

  it('presents safe API errors, request IDs, stale data, and retry', async () => {
    const retry = vi.fn()
    render(
      <ErrorState
        error={
          new ApiClientError('postgres://secret@host', {
            kind: 'network',
            requestId: 'req-123',
            retryable: true,
          })
        }
        onRetry={retry}
        stale
      />,
    )
    expect(screen.getByText('Refresh failed')).toBeInTheDocument()
    expect(screen.queryByText(/postgres/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByText('Technical details'))
    expect(screen.getByText('Request ID: req-123')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('suppresses cancelled request errors', () => {
    const { container } = render(
      <ErrorState error={new ApiClientError('cancelled', { kind: 'cancelled' })} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('omits request details when the API supplied no request ID', () => {
    render(<ErrorState error={new ApiClientError('failed', { kind: 'contract' })} />)
    expect(screen.queryByText('Technical details')).not.toBeInTheDocument()
  })

  it('exports only the explicitly loaded rows and disables an empty export', async () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:rows')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const columns = [
      { header: 'ID', value: (row: { id: number }) => row.id, kind: 'number' as const },
    ]
    const { rerender } = render(
      <LoadedRowsExport
        filename="loaded.csv"
        rows={[{ id: 1 }, { id: 2 }]}
        columns={columns}
      />,
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Export loaded rows (2)' }),
    )
    expect(createObjectURL).toHaveBeenCalledOnce()
    rerender(<LoadedRowsExport filename="loaded.csv" rows={[]} columns={columns} />)
    expect(
      screen.getByRole('button', { name: 'Export loaded rows (0)' }),
    ).toBeDisabled()
  })

  it('keeps pagination conservative when no total count exists', async () => {
    const previous = vi.fn()
    const next = vi.fn()
    const { rerender } = render(
      <PaginationControls
        offset={0}
        limit={20}
        returnedRowCount={20}
        onPrevious={previous}
        onNext={next}
      />,
    )
    expect(screen.getByText('Loaded rows 1–20')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Previous/ })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: /Next/ }))
    expect(next).toHaveBeenCalledOnce()

    rerender(
      <PaginationControls
        offset={20}
        limit={20}
        returnedRowCount={3}
        onPrevious={previous}
        onNext={next}
      />,
    )
    expect(screen.getByText('Loaded rows 21–23')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled()

    rerender(
      <PaginationControls
        offset={40}
        limit={20}
        returnedRowCount={0}
        onPrevious={previous}
        onNext={next}
      />,
    )
    expect(screen.getByText('No rows loaded')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Previous/ })).toBeEnabled()
  })

  it('emits controlled sort values', async () => {
    const onChange = vi.fn()
    render(
      <SortControl
        options={[
          { id: 'sales', label: 'Sales' },
          { id: 'orders', label: 'Orders' },
        ]}
        sortBy="sales"
        direction="desc"
        onChange={onChange}
      />,
    )
    await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'orders')
    expect(onChange).toHaveBeenCalledWith('orders', 'desc')
    await userEvent.selectOptions(screen.getByLabelText('Direction'), 'asc')
    expect(onChange).toHaveBeenCalledWith('sales', 'asc')
  })

  it('applies valid month bounds only on command and rejects inverted ranges', async () => {
    const onApply = vi.fn()
    const onReset = vi.fn()
    render(
      <MonthRangeFilter
        value={{ start: '', end: '' }}
        onApply={onApply}
        onReset={onReset}
      />,
    )
    fireEvent.change(screen.getByLabelText('Start month'), {
      target: { value: '2018-08' },
    })
    fireEvent.change(screen.getByLabelText('End month'), {
      target: { value: '2018-05' },
    })
    expect(onApply).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Start month must not be after end month',
    )

    fireEvent.change(screen.getByLabelText('End month'), {
      target: { value: '2018-09' },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(onApply).toHaveBeenCalledWith({
      start_date: '2018-08-01',
      end_date: '2018-09-01',
    })
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(onReset).toHaveBeenCalledOnce()
  })

  it('supports one inclusive month bound and rejects configured out-of-range months', async () => {
    const onApply = vi.fn()
    render(
      <MonthRangeFilter
        value={{ start: '', end: '' }}
        min="2017-01"
        max="2018-12"
        onApply={onApply}
        onReset={() => {}}
      />,
    )
    fireEvent.change(screen.getByLabelText('Start month'), {
      target: { value: '2018-05' },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(onApply).toHaveBeenCalledWith({ start_date: '2018-05-01' })

    fireEvent.change(screen.getByLabelText('Start month'), {
      target: { value: '2019-01' },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(screen.getByRole('alert')).toHaveTextContent('2018-12 or earlier')
  })

  it('renders chart loading, empty, and stale error states locally', () => {
    const { rerender } = render(
      <ChartCard title="Trend" description="Monthly sales" scope="Monthly" loading>
        <div>chart</div>
      </ChartCard>,
    )
    expect(screen.getByRole('status', { name: 'Loading Trend' })).toBeInTheDocument()
    rerender(
      <ChartCard title="Trend" description="Monthly sales" scope="Monthly" empty>
        <div>chart</div>
      </ChartCard>,
    )
    expect(screen.getByText('No data available')).toBeInTheDocument()
    rerender(
      <ChartCard
        title="Trend"
        description="Monthly sales"
        scope="Monthly"
        error={new ApiClientError('failed', { kind: 'timeout' })}
        stale
      >
        <div>stale chart</div>
      </ChartCard>,
    )
    expect(screen.getByText('stale chart')).toBeInTheDocument()
    expect(screen.getByText('Refresh failed')).toBeInTheDocument()
  })
})
