import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import { analyticsFixtures } from '@/test/api-fixtures'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'

const base = 'http://127.0.0.1:8000'
const rows = Array.from({ length: 20 }, (_, index) => ({
  seller_id: `seller_${index}`,
  seller_city: index === 1 ? ' =SUM(1,1)' : `city_${index}`,
  seller_state: index === 2 ? 'RJ' : 'SP',
  total_orders: 100 - index,
  items_sold: 120 - index,
  product_revenue: `${1000 - index}.123456789`,
  freight_revenue: `${100 - index}.000000001`,
  total_sales: `${1100 - index}.123456790`,
  avg_order_value: index === 19 ? null : `${11 + index}.123456789`,
  delivered_orders: 90 - index,
  evaluated_orders: 80 - index,
  delayed_orders: index,
  delay_rate: index === 19 ? null : `${index}.1234`,
  sales_share_pct: index === 19 ? null : `${20 - index}.1234`,
  sales_rank: index + 1,
}))

function response(
  url: URL,
  data = rows.slice(0, Number(url.searchParams.get('limit'))),
) {
  return HttpResponse.json({
    data,
    meta: {
      ...analyticsFixtures.sellers.meta,
      limit: Number(url.searchParams.get('limit') ?? 20),
      offset: Number(url.searchParams.get('offset') ?? 0),
      sort_by: url.searchParams.get('sort_by') ?? 'total_sales',
      sort_order: url.searchParams.get('sort_order') ?? 'desc',
    },
  })
}

function installHandler(requests: URL[] = []) {
  server.use(
    http.get(`${base}/api/v1/analytics/sellers`, ({ request }) => {
      const url = new URL(request.url)
      requests.push(url)
      return response(url)
    }),
  )
}

describe('Seller Analytics integration', () => {
  it('keeps the top-10 ranking and paged table independent with a top-seller-only summary', async () => {
    const requests: URL[] = []
    installHandler(requests)
    renderApp(['/sellers'])

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Top 10 Sellers by Sales' },
        { timeout: 5_000 },
      ),
    ).toBeVisible()
    expect(
      await screen.findByRole('table', { name: 'Seller performance details' }),
    ).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Top Seller Summary' })).toBeVisible()
    expect(screen.getAllByText('Top-ranked seller').length).toBeGreaterThan(0)
    expect(screen.getAllByText('R$ 1,100.12').length).toBeGreaterThan(0)
    expect(screen.getByText(/not unique global orders/i)).toBeVisible()
    expect(screen.queryByText(/total sellers/i)).toBeNull()

    await waitFor(() => expect(requests).toHaveLength(2))
    expect(
      requests.map(
        (url) => `${url.searchParams.get('limit')}:${url.searchParams.get('offset')}`,
      ),
    ).toEqual(expect.arrayContaining(['10:0', '20:0']))
  })

  it('delegates sorting and pagination, recovers from a terminal page, and searches locally', async () => {
    const requests: URL[] = []
    installHandler(requests)
    server.use(
      http.get(`${base}/api/v1/analytics/sellers`, ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)
        return response(url, Number(url.searchParams.get('offset')) === 20 ? [] : rows)
      }),
    )
    renderApp(['/sellers'])
    await screen.findByRole('table', { name: 'Seller performance details' })

    fireEvent.change(screen.getByLabelText('Sort by'), {
      target: { value: 'seller_id' },
    })
    await waitFor(() =>
      expect(
        requests.some((url) => url.searchParams.get('sort_by') === 'seller_id'),
      ).toBe(true),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() =>
      expect(requests.some((url) => url.searchParams.get('offset') === '20')).toBe(
        true,
      ),
    )
    await waitFor(() => expect(screen.getByText('Loaded rows 1–20')).toBeVisible())
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Search loaded rows'), {
      target: { value: 'seller_7' },
    })
    expect(screen.getByText('1 matching loaded row(s)')).toBeVisible()
    const table = screen.getByRole('table', { name: 'Seller performance details' })
    expect(within(table).getByText('seller_7')).toBeVisible()
    expect(within(table).queryByText('seller_8')).toBeNull()
    expect(requests.filter((url) => url.pathname.endsWith('/sellers'))).toHaveLength(4)
  })

  it('exports only searched loaded rows with exact decimals and formula protection', async () => {
    installHandler()
    const createObjectUrl = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:test')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    renderApp(['/sellers'])
    await screen.findByRole('table', { name: 'Seller performance details' })

    fireEvent.change(screen.getByLabelText('Search loaded rows'), {
      target: { value: 'SUM' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Export loaded rows (1)' }))

    const blob = createObjectUrl.mock.calls[0]?.[0]
    expect(blob).toBeInstanceOf(Blob)
    const csv = await (blob as Blob).text()
    expect(csv).toContain("' =SUM(1,1)")
    expect(csv).toContain('1099.123456790')
    expect(csv).not.toContain('seller_2')
  })

  it('keeps ranking empty and table contract errors isolated, including request IDs', async () => {
    server.use(
      http.get(`${base}/api/v1/analytics/sellers`, ({ request }) => {
        const url = new URL(request.url)
        if (url.searchParams.get('limit') === '10') return response(url, [])
        return HttpResponse.json(
          { data: [{ seller_id: 'invalid' }], meta: analyticsFixtures.sellers.meta },
          { headers: { 'X-Request-ID': 'seller-table-invalid' } },
        )
      }),
    )
    renderApp(['/sellers'])

    const ranking = (
      await screen.findByRole(
        'heading',
        { name: 'Top 10 Sellers by Sales' },
        { timeout: 5_000 },
      )
    ).closest('[data-slot="card"]')
    expect(
      await within(ranking as HTMLElement).findByText('No data available'),
    ).toBeVisible()
    expect(
      await screen.findByText('The response did not match the approved API contract.'),
    ).toBeVisible()
    fireEvent.click(screen.getByText('Technical details'))
    expect(screen.getByText('Request ID: seller-table-invalid')).toBeVisible()
  })

  it('retains stale table rows and the request ID after a failed refresh', async () => {
    let tableRequests = 0
    server.use(
      http.get(`${base}/api/v1/analytics/sellers`, ({ request }) => {
        const url = new URL(request.url)
        if (url.searchParams.get('limit') === '20') tableRequests += 1
        if (url.searchParams.get('limit') === '20' && tableRequests > 1) {
          return HttpResponse.json(
            { data: [{ seller_id: 'invalid' }], meta: analyticsFixtures.sellers.meta },
            { headers: { 'X-Request-ID': 'seller-refresh-invalid' } },
          )
        }
        return response(url)
      }),
    )
    renderApp(['/sellers'])
    await screen.findByRole('table', { name: 'Seller performance details' })

    fireEvent.click(screen.getByRole('button', { name: 'Refresh loaded rows' }))

    expect(await screen.findByText('Refresh failed')).toBeVisible()
    expect(screen.getByText(/Previously loaded data is still displayed/)).toBeVisible()
    fireEvent.click(screen.getByText('Technical details'))
    expect(screen.getByText('Request ID: seller-refresh-invalid')).toBeVisible()
    expect(
      screen.getByRole('table', { name: 'Seller performance details' }),
    ).toBeVisible()
  })

  it('cancels superseded page requests during rapid parameter changes', async () => {
    const requests: URL[] = []
    let aborted = false
    installHandler(requests)
    server.use(
      http.get(`${base}/api/v1/analytics/sellers`, async ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)
        if (url.searchParams.get('offset') === '20') {
          request.signal.addEventListener('abort', () => {
            aborted = true
          })
          await delay(500)
        }
        return response(url)
      }),
    )
    renderApp(['/sellers'])
    await screen.findByRole('table', { name: 'Seller performance details' })

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() =>
      expect(requests.some((url) => url.searchParams.get('offset') === '20')).toBe(
        true,
      ),
    )
    fireEvent.change(screen.getByLabelText('Sort by'), {
      target: { value: 'items_sold' },
    })

    await waitFor(() => expect(aborted).toBe(true))
    await waitFor(() =>
      expect(
        requests.some(
          (url) =>
            url.searchParams.get('offset') === '0' &&
            url.searchParams.get('sort_by') === 'items_sold',
        ),
      ).toBe(true),
    )
  }, 10_000)
})
