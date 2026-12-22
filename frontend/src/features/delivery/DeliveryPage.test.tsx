import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { DeliveryPerformanceResponse } from '@/api/contracts/types'
import { analyticsFixtures } from '@/test/api-fixtures'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'

const base = 'http://127.0.0.1:8000'
const overview = {
  ...analyticsFixtures.overview,
  data: {
    ...analyticsFixtures.overview.data,
    total_orders: 99441,
    delivered_orders: 96470,
    delayed_orders: 6535,
    delay_rate: '6.7700',
    avg_delivery_days: '12.500000001',
  },
}
const rows: DeliveryPerformanceResponse['data'] = [
  {
    purchase_month: '2018-01-01',
    total_orders: 5,
    delivered_orders: 4,
    evaluated_orders: 3,
    delayed_orders: 1,
    on_time_orders: 2,
    unknown_delivery_status: 2,
    delay_rate: '33.333333333',
    on_time_rate: '66.666666667',
    avg_delivery_days: '10.123456789',
    avg_delivery_delay_days: '-2.500000001',
  },
  {
    purchase_month: '2018-02-01',
    total_orders: 3,
    delivered_orders: 2,
    evaluated_orders: 1,
    delayed_orders: 1,
    on_time_orders: 0,
    unknown_delivery_status: 2,
    delay_rate: '100',
    on_time_rate: '0',
    avg_delivery_days: null,
    avg_delivery_delay_days: '0',
  },
]

function monthlyResponse(url: URL, data = rows) {
  return HttpResponse.json({
    data,
    meta: {
      ...analyticsFixtures.delivery.meta,
      scope: url.searchParams.size ? 'filtered_period' : 'all_time',
      start_date: url.searchParams.get('start_date'),
      end_date: url.searchParams.get('end_date'),
    },
  })
}

function installHandlers(requests: URL[] = []) {
  server.use(
    http.get(`${base}/api/v1/analytics/overview`, ({ request }) => {
      requests.push(new URL(request.url))
      return HttpResponse.json(overview)
    }),
    http.get(`${base}/api/v1/analytics/delivery/monthly`, ({ request }) => {
      const url = new URL(request.url)
      requests.push(url)
      return monthlyResponse(url)
    }),
  )
}

describe('Delivery Analytics integration', () => {
  it('maps global KPIs and monthly fields without averaging rates or losing negatives', async () => {
    const requests: URL[] = []
    installHandlers(requests)
    renderApp(['/delivery'])

    expect(await screen.findByText('99,441', {}, { timeout: 5_000 })).toBeVisible()
    expect(screen.getByText('96,470')).toBeVisible()
    expect(screen.getByText('6,535')).toBeVisible()
    expect(screen.getByText('6.77%')).toBeVisible()
    expect(screen.getByText('12.50')).toBeVisible()

    const summary = screen
      .getByRole('heading', { name: 'Filtered Delivery Summary' })
      .closest('[data-slot="card"]')
    expect(await within(summary as HTMLElement).findAllByText('50.00%')).toHaveLength(2)
    expect(within(summary as HTMLElement).getByText('8')).toBeVisible()
    expect(within(summary as HTMLElement).getAllByText('4')).toHaveLength(2)
    expect(screen.queryByText('66.67%')).toBeNull()

    const difference = screen
      .getByRole('heading', { name: 'Average Delivery Difference' })
      .closest('[data-slot="card"]')
    fireEvent.click(within(difference as HTMLElement).getByText('View chart data'))
    expect(within(difference as HTMLElement).getByText('-2.50 days')).toBeVisible()
    expect(within(difference as HTMLElement).getByText('0.00 days')).toBeVisible()

    await waitFor(() => expect(requests).toHaveLength(2))
    expect(requests.map((url) => url.pathname).sort()).toEqual([
      '/api/v1/analytics/delivery/monthly',
      '/api/v1/analytics/overview',
    ])
  })

  it('keeps global scope isolated while filters cancel superseded monthly requests', async () => {
    const requests: URL[] = []
    let aborted = false
    server.use(
      http.get(`${base}/api/v1/analytics/overview`, ({ request }) => {
        requests.push(new URL(request.url))
        return HttpResponse.json(overview)
      }),
      http.get(`${base}/api/v1/analytics/delivery/monthly`, async ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)
        if (url.searchParams.get('start_date') === '2018-01-01') {
          request.signal.addEventListener('abort', () => {
            aborted = true
          })
          await delay(500)
        }
        return monthlyResponse(url)
      }),
    )
    renderApp(['/delivery'])
    await screen.findByText('99,441', {}, { timeout: 5_000 })

    fireEvent.change(screen.getByLabelText('Start month'), {
      target: { value: '2018-01' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    await waitFor(() =>
      expect(
        requests.some((url) => url.searchParams.get('start_date') === '2018-01-01'),
      ).toBe(true),
    )
    fireEvent.change(screen.getByLabelText('Start month'), {
      target: { value: '2018-02' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))

    await waitFor(() => expect(aborted).toBe(true))
    await waitFor(() =>
      expect(
        requests.some((url) => url.searchParams.get('start_date') === '2018-02-01'),
      ).toBe(true),
    )
    expect(requests.filter((url) => url.pathname.endsWith('/overview'))).toHaveLength(1)
    expect(screen.getByText('99,441')).toBeVisible()
  }, 10_000)

  it('returns unavailable for zero evaluated denominator and preserves null versus zero', async () => {
    installHandlers()
    server.use(
      http.get(`${base}/api/v1/analytics/delivery/monthly`, ({ request }) =>
        monthlyResponse(new URL(request.url), [
          {
            ...rows[0]!,
            evaluated_orders: 0,
            delayed_orders: 0,
            on_time_orders: 0,
            delay_rate: null,
            on_time_rate: null,
            avg_delivery_days: null,
            avg_delivery_delay_days: '0',
          },
        ]),
      ),
    )
    renderApp(['/delivery'])

    const summary = (
      await screen.findByRole(
        'heading',
        { name: 'Filtered Delivery Summary' },
        { timeout: 5_000 },
      )
    ).closest('[data-slot="card"]')
    expect(
      await within(summary as HTMLElement).findAllByText('Not available'),
    ).toHaveLength(2)

    const difference = screen
      .getByRole('heading', { name: 'Average Delivery Difference' })
      .closest('[data-slot="card"]')
    fireEvent.click(within(difference as HTMLElement).getByText('View chart data'))
    expect(within(difference as HTMLElement).getByText('0.00 days')).toBeVisible()
    const duration = screen
      .getByRole('heading', { name: 'Average Delivery Duration' })
      .closest('[data-slot="card"]')
    fireEvent.click(within(duration as HTMLElement).getByText('View chart data'))
    expect(
      within(duration as HTMLElement).getByText('Not available days'),
    ).toBeVisible()
  })

  it('keeps successful global KPIs available during monthly loading, empty and error states', async () => {
    installHandlers()
    server.use(
      http.get(`${base}/api/v1/analytics/delivery/monthly`, async ({ request }) => {
        await delay(150)
        return monthlyResponse(new URL(request.url), [])
      }),
    )
    renderApp(['/delivery'])

    expect(await screen.findByText('99,441', {}, { timeout: 5_000 })).toBeVisible()
    expect(screen.getByText('Loading filtered delivery summary')).toBeVisible()
    expect(await screen.findAllByText('No data available')).toHaveLength(6)
    expect(screen.getByText('99,441')).toBeVisible()
  })

  it('isolates a monthly contract error and exposes its request ID', async () => {
    installHandlers()
    server.use(
      http.get(`${base}/api/v1/analytics/delivery/monthly`, () =>
        HttpResponse.json(
          {
            data: [{ purchase_month: 'invalid' }],
            meta: analyticsFixtures.delivery.meta,
          },
          { headers: { 'X-Request-ID': 'delivery-invalid' } },
        ),
      ),
    )
    renderApp(['/delivery'])

    expect(await screen.findByText('99,441', {}, { timeout: 5_000 })).toBeVisible()
    expect(
      await screen.findAllByText(
        'The response did not match the approved API contract.',
      ),
    ).toHaveLength(6)
    fireEvent.click(screen.getAllByText('Technical details')[0] as HTMLElement)
    expect(screen.getAllByText('Request ID: delivery-invalid')[0]).toBeVisible()
  })

  it('retains monthly data and reports stale state after a failed refresh', async () => {
    installHandlers()
    let monthlyRequests = 0
    server.use(
      http.get(`${base}/api/v1/analytics/delivery/monthly`, ({ request }) => {
        monthlyRequests += 1
        if (monthlyRequests > 1) {
          return HttpResponse.json(
            {
              data: [{ purchase_month: 'invalid' }],
              meta: analyticsFixtures.delivery.meta,
            },
            { headers: { 'X-Request-ID': 'delivery-refresh-invalid' } },
          )
        }
        return monthlyResponse(new URL(request.url))
      }),
    )
    renderApp(['/delivery'])
    expect(await screen.findAllByText('50.00%', {}, { timeout: 5_000 })).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'Refresh monthly delivery' }))

    expect(await screen.findAllByText('Refresh failed')).toHaveLength(6)
    expect(
      screen.getAllByText(/Previously loaded data is still displayed/),
    ).toHaveLength(6)
    expect(screen.getAllByText('50.00%').length).toBeGreaterThan(0)
  }, 10_000)
})
