import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'

import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'

const apiBase = 'http://127.0.0.1:8000'

describe('application navigation', () => {
  it('redirects the root route to the overview', async () => {
    const { router } = renderApp(['/'])
    expect(
      await screen.findByRole('heading', { name: 'Executive Overview' }),
    ).toBeVisible()
    expect(router.state.location.pathname).toBe('/overview')
  })

  it('marks the current route as active and toggles the desktop sidebar', async () => {
    const user = userEvent.setup()
    renderApp(['/sales'])
    const activeLink = await screen.findByRole('link', { name: 'Sales & Products' })
    expect(activeLink).toHaveAttribute('aria-current', 'page')

    const sidebar = screen.getByTestId('desktop-sidebar').closest('.app-grid')
    const toggle = screen.getByRole('button', { name: 'Collapse sidebar' })
    await user.click(toggle)
    expect(sidebar).toHaveAttribute('data-collapsed', 'true')
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
  })

  it.each([
    ['/overview', 'Executive Overview'],
    ['/sales', 'Sales & Products'],
    ['/sellers', 'Seller Analytics'],
    ['/delivery', 'Delivery Analytics'],
    ['/customers', 'Customer Experience'],
    ['/ml-insights', 'Historical ML Insights'],
  ])(
    'renders the placeholder for %s without fabricated metrics',
    async (path, title) => {
      const { container } = renderApp([path])
      expect(await screen.findByRole('heading', { name: title })).toBeVisible()
      expect(screen.getByText('Data integration not yet implemented')).toBeVisible()
      expect(container).not.toHaveTextContent('R$')
      expect(container).not.toHaveTextContent('99,441')
      expect(container).not.toHaveTextContent('15,843,553')
    },
  )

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
    renderApp(['/overview'])
    expect(
      await screen.findByRole('button', { name: 'Collapse sidebar' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: /Theme preference/ })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeVisible()
  })
})
