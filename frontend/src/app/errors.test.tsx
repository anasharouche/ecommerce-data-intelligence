import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'

import { RouteErrorPage } from '@/app/RouteErrorPage'
import { RootErrorBoundary } from '@/components/RootErrorBoundary'

function BrokenComponent(): never {
  throw new Error('test-only render failure')
}

describe('error boundaries', () => {
  it('normalizes route errors', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => {
            throw new Response(null, { status: 503 })
          },
          element: <div>unreachable</div>,
          errorElement: <RouteErrorPage />,
        },
      ],
      { initialEntries: ['/'] },
    )
    render(<RouterProvider router={router} />)
    expect(await screen.findByText(/The route returned an error \(503\)/)).toBeVisible()
  })

  it('contains unexpected rendering failures', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(
      <RootErrorBoundary>
        <BrokenComponent />
      </RootErrorBoundary>,
    )
    expect(screen.getByText('The interface could not be displayed')).toBeVisible()
    consoleError.mockRestore()
  })
})
