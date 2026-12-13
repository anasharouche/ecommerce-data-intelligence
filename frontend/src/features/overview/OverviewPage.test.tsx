import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { analyticsFixtures } from '@/test/api-fixtures'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'

const base = 'http://127.0.0.1:8000'
const category = {
  category_name: 'health_beauty',
  items_sold: 10,
  total_orders: 9,
  distinct_products: 8,
  product_revenue: '100.123456789',
  freight_revenue: '20.00',
  total_sales: '120.123456789',
  avg_item_price: '10.0123456789',
  sales_share_pct: '12.3456',
  sales_rank: 1,
}

function handlers(requests: string[] = []) {
  server.use(
    http.get(`${base}/api/v1/analytics/overview`, ({ request }) => {
      requests.push(new URL(request.url).pathname)
      return HttpResponse.json(analyticsFixtures.overview)
    }),
    http.get(`${base}/api/v1/analytics/sales/monthly`, ({ request }) => {
      requests.push(new URL(request.url).pathname + new URL(request.url).search)
      return HttpResponse.json(analyticsFixtures.sales)
    }),
    http.get(`${base}/api/v1/analytics/categories`, ({ request }) => {
      requests.push(new URL(request.url).pathname + new URL(request.url).search)
      return HttpResponse.json({
        data: [category],
        meta: { ...analyticsFixtures.categories.meta, limit: 10 },
      })
    }),
  )
}

describe('Executive Overview analytics groups', () => {
  it('renders five exact global KPIs and three isolated request groups', async () => {
    const requests: string[] = []
    handlers(requests)
    renderApp(['/overview'])

    expect(
      await screen.findByText('R$ 1,234,567,890.12', {}, { timeout: 5_000 }),
    ).toBeVisible()
    expect(screen.getAllByText('Not available').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Monthly Sales' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Top 10 Categories' })).toBeVisible()
    await screen.findByText('health_beauty', {}, { timeout: 5_000 })

    expect(requests).toHaveLength(3)
    expect(
      requests.filter((value) => value.startsWith('/api/v1/analytics/overview')),
    ).toHaveLength(1)
    expect(requests.find((value) => value.includes('/categories'))).toContain(
      'limit=10',
    )
    expect(requests.find((value) => value.includes('/categories'))).toContain(
      'sort_by=total_sales',
    )
  })

  it('applies the month range only to monthly sales', async () => {
    const requests: string[] = []
    handlers(requests)
    renderApp(['/overview'])
    await screen.findByText('health_beauty')

    fireEvent.change(screen.getByLabelText('Start month'), {
      target: { value: '2018-01' },
    })
    fireEvent.change(screen.getByLabelText('End month'), {
      target: { value: '2018-03' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))

    await waitFor(() =>
      expect(requests.filter((value) => value.includes('/sales/monthly'))).toHaveLength(
        2,
      ),
    )
    const latest = requests.filter((value) => value.includes('/sales/monthly')).at(-1)
    expect(latest).toContain('start_date=2018-01-01')
    expect(latest).toContain('end_date=2018-03-01')
    expect(
      requests.filter((value) => value.startsWith('/api/v1/analytics/overview')),
    ).toHaveLength(1)
    expect(requests.filter((value) => value.includes('/categories'))).toHaveLength(1)
  })

  it('isolates an invalid category response from valid KPI and monthly data', async () => {
    handlers()
    server.use(
      http.get(`${base}/api/v1/analytics/categories`, () =>
        HttpResponse.json(
          {
            data: [{ category_name: 'invalid' }],
            meta: analyticsFixtures.categories.meta,
          },
          { headers: { 'X-Request-ID': 'category-contract-error' } },
        ),
      ),
    )
    renderApp(['/overview'])

    expect(await screen.findByText('R$ 1,234,567,890.12')).toBeVisible()
    expect(screen.getByText('Jan 2018')).toBeInTheDocument()
    const categoryCard = screen
      .getByRole('heading', { name: 'Top 10 Categories' })
      .closest('[data-slot="card"]')
    expect(categoryCard).not.toBeNull()
    expect(
      within(categoryCard as HTMLElement).getByText(
        'The response did not match the approved API contract.',
      ),
    ).toBeVisible()
    expect(
      within(categoryCard as HTMLElement).getByText(
        'Request ID: category-contract-error',
      ),
    ).toBeInTheDocument()
  })

  it('keeps loading and empty states independent by query group', async () => {
    server.use(
      http.get(`${base}/api/v1/analytics/overview`, async () => {
        await delay(80)
        return HttpResponse.json(analyticsFixtures.overview)
      }),
      http.get(`${base}/api/v1/analytics/sales/monthly`, async () => {
        await delay(120)
        return HttpResponse.json({ ...analyticsFixtures.sales, data: [] })
      }),
      http.get(`${base}/api/v1/analytics/categories`, async () => {
        await delay(160)
        return HttpResponse.json({
          ...analyticsFixtures.categories,
          meta: { ...analyticsFixtures.categories.meta, limit: 10 },
        })
      }),
    )
    renderApp(['/overview'])

    expect(
      await screen.findByRole('status', { name: 'Loading Total Sales' }),
    ).toBeVisible()
    expect(screen.getByRole('status', { name: 'Loading Monthly Sales' })).toBeVisible()
    expect(
      screen.getByRole('status', { name: 'Loading Top 10 Categories' }),
    ).toBeVisible()
    await waitFor(() =>
      expect(screen.getAllByText('No data available')).toHaveLength(2),
    )
  })
})
