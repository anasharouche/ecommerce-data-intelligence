import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import { analyticsFixtures } from '@/test/api-fixtures'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'

const base = 'http://127.0.0.1:8000'
const rows = Array.from({ length: 20 }, (_, index) => ({
  category_name: index === 0 ? 'health_beauty' : `category_${index}`,
  items_sold: 100 - index,
  total_orders: 90 - index,
  distinct_products: 80 - index,
  product_revenue: `${1000 - index}.123456789`,
  freight_revenue: `${100 - index}.000000001`,
  total_sales: `${1100 - index}.123456790`,
  avg_item_price: index === 19 ? null : `${10 + index}.123456789`,
  sales_share_pct: index === 19 ? null : `${20 - index}.1234`,
  sales_rank: index + 1,
}))

function installHandlers(requests: URL[] = [], monthlyDelay = 0) {
  server.use(
    http.get(`${base}/api/v1/analytics/overview`, () =>
      HttpResponse.json(analyticsFixtures.overview),
    ),
    http.get(`${base}/api/v1/analytics/sales/monthly`, async ({ request }) => {
      const url = new URL(request.url)
      requests.push(url)
      if (monthlyDelay && url.searchParams.has('start_date')) await delay(monthlyDelay)
      return HttpResponse.json(analyticsFixtures.sales)
    }),
    http.get(`${base}/api/v1/analytics/categories`, ({ request }) => {
      const url = new URL(request.url)
      requests.push(url)
      const limit = Number(url.searchParams.get('limit') ?? 20)
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const sortBy = url.searchParams.get('sort_by') ?? 'total_sales'
      const sortOrder = url.searchParams.get('sort_order') ?? 'desc'
      return HttpResponse.json({
        data: rows.slice(0, limit),
        meta: {
          ...analyticsFixtures.categories.meta,
          limit,
          offset,
          sort_by: sortBy,
          sort_order: sortOrder,
        },
      })
    }),
  )
}

describe('Sales & Products integration', () => {
  it('renders global KPIs, separate payments, monthly analysis and independent category groups', async () => {
    const requests: URL[] = []
    installHandlers(requests)
    renderApp(['/sales'])

    expect(
      await screen.findByRole('heading', { name: 'Monthly Sales' }, { timeout: 5_000 }),
    ).toBeVisible()
    for (const name of [
      'Monthly Orders',
      'Revenue Composition',
      'Sales Growth',
      'Top Categories by Sales',
      'Top Categories by Items',
      'Category Detail',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeVisible()
    }
    const payments = screen
      .getByRole('heading', { name: 'Payments' })
      .closest('[data-slot="card"]')
    expect(payments).not.toBeNull()
    expect(await within(payments as HTMLElement).findByText('R$ 0.00')).toBeVisible()
    expect(
      await screen.findByRole('table', { name: 'Category sales details' }),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Export loaded rows (20)' }),
    ).toBeEnabled()

    await waitFor(() => expect(requests).toHaveLength(4))
    const categoryRequests = requests.filter((url) =>
      url.pathname.endsWith('/categories'),
    )
    expect(categoryRequests).toHaveLength(3)
    expect(
      categoryRequests
        .map(
          (url) =>
            `${url.searchParams.get('limit')}:${url.searchParams.get('sort_by')}`,
        )
        .sort(),
    ).toEqual(['10:items_sold', '10:total_sales', '20:total_sales'])
  }, 10_000)

  it('isolates monthly filtering and keeps previous monthly data while the replacement loads', async () => {
    const requests: URL[] = []
    installHandlers(requests, 250)
    renderApp(['/sales'])
    expect(await screen.findAllByText('Jan 2018', {}, { timeout: 5_000 })).toHaveLength(
      4,
    )

    fireEvent.change(screen.getByLabelText('Start month'), {
      target: { value: '2018-02' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findAllByText('Updating monthly data…')).toHaveLength(4)
    expect(screen.getAllByText('Jan 2018')).toHaveLength(4)
    await waitFor(() =>
      expect(
        requests.filter((url) => url.pathname.endsWith('/sales/monthly')),
      ).toHaveLength(2),
    )
    expect(requests.filter((url) => url.pathname.endsWith('/categories'))).toHaveLength(
      3,
    )
    expect(requests.at(-1)?.searchParams.get('start_date')).toBe('2018-02-01')
  }, 10_000)

  it('delegates sorting and pagination to the server and exports only loaded rows', async () => {
    const requests: URL[] = []
    installHandlers(requests)
    server.use(
      http.get(`${base}/api/v1/analytics/categories`, ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)
        const limit = Number(url.searchParams.get('limit') ?? 20)
        const offset = Number(url.searchParams.get('offset') ?? 0)
        const sortBy = url.searchParams.get('sort_by') ?? 'total_sales'
        const sortOrder = url.searchParams.get('sort_order') ?? 'desc'
        return HttpResponse.json({
          data: offset === 20 ? [] : rows.slice(0, limit),
          meta: {
            ...analyticsFixtures.categories.meta,
            limit,
            offset,
            sort_by: sortBy,
            sort_order: sortOrder,
          },
        })
      }),
    )
    const createObjectUrl = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:test')
    const revokeObjectUrl = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined)
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined)
    renderApp(['/sales'])
    await screen.findByRole('table', { name: 'Category sales details' })

    fireEvent.change(screen.getByLabelText('Sort by'), {
      target: { value: 'category_name' },
    })
    await waitFor(() =>
      expect(
        requests.some(
          (url) =>
            url.searchParams.get('limit') === '20' &&
            url.searchParams.get('sort_by') === 'category_name',
        ),
      ).toBe(true),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() =>
      expect(requests.some((url) => url.searchParams.get('offset') === '20')).toBe(
        true,
      ),
    )
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled(),
    )
    expect(screen.getByText('Loaded rows 1–20')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: /Export loaded rows/ }))
    expect(createObjectUrl).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:test')
  })

  it('keeps table data available when one ranking is empty and the other fails contract validation', async () => {
    installHandlers()
    server.use(
      http.get(`${base}/api/v1/analytics/categories`, ({ request }) => {
        const url = new URL(request.url)
        const limit = Number(url.searchParams.get('limit'))
        const sortBy = url.searchParams.get('sort_by')
        if (limit === 10 && sortBy === 'total_sales')
          return HttpResponse.json({
            data: [],
            meta: { ...analyticsFixtures.categories.meta, limit: 10 },
          })
        if (limit === 10 && sortBy === 'items_sold')
          return HttpResponse.json({
            data: [{ category_name: 'broken' }],
            meta: {
              ...analyticsFixtures.categories.meta,
              limit: 10,
              sort_by: 'items_sold',
            },
          })
        return HttpResponse.json({
          data: rows,
          meta: analyticsFixtures.categories.meta,
        })
      }),
    )
    renderApp(['/sales'])

    expect(
      await screen.findByRole('table', { name: 'Category sales details' }),
    ).toBeVisible()
    const salesCard = screen
      .getByRole('heading', { name: 'Top Categories by Sales' })
      .closest('[data-slot="card"]')
    const itemsCard = screen
      .getByRole('heading', { name: 'Top Categories by Items' })
      .closest('[data-slot="card"]')
    expect(
      within(salesCard as HTMLElement).getByText('No data available'),
    ).toBeVisible()
    expect(
      within(itemsCard as HTMLElement).getByText(
        'The response did not match the approved API contract.',
      ),
    ).toBeVisible()
  })

  it('retains stale monthly data and reports a failed filtered refresh', async () => {
    installHandlers()
    let monthlyRequests = 0
    server.use(
      http.get(`${base}/api/v1/analytics/sales/monthly`, () => {
        monthlyRequests += 1
        if (monthlyRequests > 1) {
          return HttpResponse.json(
            { data: [{ sales_month: 'invalid' }], meta: analyticsFixtures.sales.meta },
            { headers: { 'X-Request-ID': 'monthly-refresh-error' } },
          )
        }
        return HttpResponse.json(analyticsFixtures.sales)
      }),
    )
    renderApp(['/sales'])
    expect(await screen.findAllByText('Jan 2018', {}, { timeout: 5_000 })).toHaveLength(
      4,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Refresh monthly data' }))

    expect(await screen.findAllByText('Refresh failed')).toHaveLength(4)
    expect(
      screen.getAllByText(/Previously loaded data is still displayed/),
    ).toHaveLength(4)
    expect(screen.getAllByText('Jan 2018')).toHaveLength(4)
    expect(screen.getAllByText('Request ID: monthly-refresh-error')).toHaveLength(4)
  }, 10_000)
})
