import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'

import { analyticsFixtures, mlFixtures } from '@/test/api-fixtures'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'

const apiBase = 'http://127.0.0.1:8000'

function installMlHandlers() {
  server.use(
    http.get(`${apiBase}/api/v1/ml/metadata`, () =>
      HttpResponse.json(mlFixtures.metadata),
    ),
    http.get(`${apiBase}/api/v1/ml/evaluation/summary`, () =>
      HttpResponse.json(mlFixtures.summary),
    ),
    http.get(`${apiBase}/api/v1/ml/evaluation/monthly`, () =>
      HttpResponse.json(mlFixtures.monthly),
    ),
    http.get(`${apiBase}/api/v1/ml/limitations`, () =>
      HttpResponse.json(mlFixtures.limitations),
    ),
  )
}

function installAnalyticsHandlers() {
  server.use(
    http.get(`${apiBase}/api/v1/analytics/overview`, () =>
      HttpResponse.json(analyticsFixtures.overview),
    ),
    http.get(`${apiBase}/api/v1/analytics/sales/monthly`, () =>
      HttpResponse.json(analyticsFixtures.sales),
    ),
    http.get(`${apiBase}/api/v1/analytics/delivery/monthly`, () =>
      HttpResponse.json(analyticsFixtures.delivery),
    ),
    http.get(`${apiBase}/api/v1/analytics/reviews/monthly`, () =>
      HttpResponse.json(analyticsFixtures.reviews),
    ),
    http.get(`${apiBase}/api/v1/analytics/delivery-satisfaction`, () =>
      HttpResponse.json(analyticsFixtures.deliverySatisfaction),
    ),
    http.get(`${apiBase}/api/v1/analytics/categories`, ({ request }) => {
      const url = new URL(request.url)
      return HttpResponse.json({
        data: [],
        meta: {
          ...analyticsFixtures.categories.meta,
          limit: Number(url.searchParams.get('limit') ?? 20),
          offset: Number(url.searchParams.get('offset') ?? 0),
          sort_by: url.searchParams.get('sort_by') ?? 'total_sales',
          sort_order: url.searchParams.get('sort_order') ?? 'desc',
        },
      })
    }),
    http.get(`${apiBase}/api/v1/analytics/sellers`, ({ request }) => {
      const url = new URL(request.url)
      return HttpResponse.json({
        data: [],
        meta: {
          ...analyticsFixtures.sellers.meta,
          limit: Number(url.searchParams.get('limit') ?? 20),
          offset: Number(url.searchParams.get('offset') ?? 0),
          sort_by: url.searchParams.get('sort_by') ?? 'total_sales',
          sort_order: url.searchParams.get('sort_order') ?? 'desc',
        },
      })
    }),
  )
}

describe('application navigation', () => {
  it('redirects the root route to the overview', async () => {
    installAnalyticsHandlers()
    const { router } = renderApp(['/'])
    expect(
      await screen.findByRole(
        'heading',
        { name: 'Executive Overview' },
        { timeout: 5_000 },
      ),
    ).toBeVisible()
    expect(router.state.location.pathname).toBe('/overview')
  })

  it('marks the current route as active and toggles the desktop sidebar', async () => {
    installAnalyticsHandlers()
    const user = userEvent.setup()
    renderApp(['/sales'])
    const activeLink = await screen.findByRole(
      'link',
      { name: 'Sales & Products' },
      { timeout: 5_000 },
    )
    expect(activeLink).toHaveAttribute('aria-current', 'page')

    const sidebar = screen.getByTestId('desktop-sidebar').closest('.app-grid')
    const toggle = screen.getByRole('button', { name: 'Collapse sidebar' })
    await user.click(toggle)
    expect(sidebar).toHaveAttribute('data-collapsed', 'true')
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
  })

  it.each([['/ml-insights', 'Historical ML Insights']])(
    'renders %s without fabricated Analytics metrics',
    async (path, title) => {
      if (path === '/ml-insights') installMlHandlers()
      const { container } = renderApp([path])
      expect(await screen.findByRole('heading', { name: title })).toBeVisible()
      if (path === '/ml-insights') {
        expect(await screen.findByLabelText('Average precision')).toBeVisible()
      } else {
        expect(screen.getByText('Data integration not yet implemented')).toBeVisible()
      }
      expect(container).not.toHaveTextContent('R$')
      expect(container).not.toHaveTextContent('99,441')
      expect(container).not.toHaveTextContent('15,843,553')
    },
  )

  it.each([
    ['/overview', 'Executive Overview'],
    ['/sales', 'Sales & Products'],
    ['/sellers', 'Seller Analytics'],
    ['/delivery', 'Delivery Analytics'],
    ['/customers', 'Customer Experience'],
  ])('renders the implemented analytics page for %s', async (path, title) => {
    installAnalyticsHandlers()
    renderApp([path])
    expect(
      await screen.findByRole('heading', { name: title }, { timeout: 5_000 }),
    ).toBeVisible()
    expect(screen.queryByText('Data integration not yet implemented')).toBeNull()
  })

  it('renders live System Status without fabricated business metrics', async () => {
    server.use(
      http.get(`${apiBase}/api/v1/health/live`, () =>
        HttpResponse.json({ status: 'ok', service: 'api', version: '0.1.0' }),
      ),
      http.get(`${apiBase}/api/v1/health/ready`, () =>
        HttpResponse.json({ status: 'ready', database: 'available' }),
      ),
    )
    const { container } = renderApp(['/system-status'])
    expect(await screen.findByRole('heading', { name: 'System Status' })).toBeVisible()
    expect(await screen.findByRole('status', { name: 'Operational' })).toBeVisible()
    expect(await screen.findByRole('status', { name: 'Available' })).toBeVisible()
    expect(container).not.toHaveTextContent('R$')
    expect(container).not.toHaveTextContent('99,441')
    expect(container).not.toHaveTextContent('15,843,553')
  })

  it('states the permanent ML governance boundary', async () => {
    installMlHandlers()
    renderApp(['/ml-insights'])
    expect(
      await screen.findByText('Historical experimental evidence only'),
    ).toBeVisible()
    expect(
      screen.getByText(/No inference, prediction, operational scoring/i),
    ).toBeVisible()
  })

  it('renders the Not Found route', async () => {
    renderApp(['/route-that-does-not-exist'])
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeVisible()
    expect(screen.getByRole('link', { name: /Return to overview/ })).toBeVisible()
  })

  it('provides accessible names for global controls', async () => {
    installAnalyticsHandlers()
    renderApp(['/overview'])
    expect(
      await screen.findByRole('button', { name: 'Collapse sidebar' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: /Theme preference/ })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeVisible()
  })
})
