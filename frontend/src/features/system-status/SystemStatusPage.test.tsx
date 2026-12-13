import { QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createApiQueryClient } from '@/api/query-client'
import { SystemStatusPage } from '@/features/system-status/SystemStatusPage'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'

const base = 'http://127.0.0.1:8000'
const live = { status: 'ok', service: 'ecommerce-api', version: '0.1.0' }
const ready = { status: 'ready', database: 'available' }
const unavailable = { status: 'not_ready', database: 'unavailable' }
const clients: ReturnType<typeof createApiQueryClient>[] = []

function renderStatus() {
  const client = createApiQueryClient()
  clients.push(client)
  return render(
    <QueryClientProvider client={client}>
      <SystemStatusPage />
    </QueryClientProvider>,
  )
}

function healthyHandlers() {
  server.use(
    http.get(`${base}/api/v1/health/live`, () =>
      HttpResponse.json(live, { headers: { 'X-Request-ID': 'live-request' } }),
    ),
    http.get(`${base}/api/v1/health/ready`, () =>
      HttpResponse.json(ready, { headers: { 'X-Request-ID': 'ready-request' } }),
    ),
  )
}

afterEach(() => {
  clients.splice(0).forEach((client) => client.clear())
  Reflect.deleteProperty(document, 'visibilityState')
  vi.useRealTimers()
})

describe('System Status health states', () => {
  it('renders independent successful liveness and readiness checks', async () => {
    healthyHandlers()
    renderStatus()

    expect(await screen.findByRole('status', { name: 'Operational' })).toBeVisible()
    expect(screen.getByRole('status', { name: 'Available' })).toBeVisible()
    expect(screen.getByText('ecommerce-api')).toBeVisible()
    expect(screen.getByText('0.1.0')).toBeVisible()
    expect(screen.getByText('Request ID: live-request')).toBeVisible()
    expect(screen.getByText('Request ID: ready-request')).toBeVisible()
    expect(screen.getAllByText('Last attempted check')).toHaveLength(2)
    expect(screen.getAllByText('Last successful check')).toHaveLength(2)
  })

  it('treats readiness 503 as an explicit unavailable result', async () => {
    server.use(
      http.get(`${base}/api/v1/health/live`, () => HttpResponse.json(live)),
      http.get(`${base}/api/v1/health/ready`, () =>
        HttpResponse.json(unavailable, { status: 503 }),
      ),
    )
    renderStatus()

    expect(await screen.findByRole('status', { name: 'Operational' })).toBeVisible()
    expect(screen.getByRole('status', { name: 'Unavailable' })).toBeVisible()
    expect(
      screen.getByText('The API explicitly reported PostgreSQL as unavailable.'),
    ).toBeVisible()
  })

  it('keeps database readiness unknown when its request fails independently', async () => {
    server.use(
      http.get(`${base}/api/v1/health/live`, () => HttpResponse.json(live)),
      http.get(`${base}/api/v1/health/ready`, () => HttpResponse.error()),
    )
    renderStatus()

    expect(await screen.findByRole('status', { name: 'Operational' })).toBeVisible()
    expect(
      screen.getByRole('status', { name: 'Database status unknown' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('status', { name: 'Unavailable' }),
    ).not.toBeInTheDocument()
  })

  it('reports API network failure without fabricating database state or retrying', async () => {
    let liveCount = 0
    let readyCount = 0
    server.use(
      http.get(`${base}/api/v1/health/live`, () => {
        liveCount += 1
        return HttpResponse.error()
      }),
      http.get(`${base}/api/v1/health/ready`, () => {
        readyCount += 1
        return HttpResponse.error()
      }),
    )
    renderStatus()

    expect(await screen.findByRole('status', { name: 'API unreachable' })).toBeVisible()
    expect(
      screen.getByRole('status', { name: 'Database status unknown' }),
    ).toBeVisible()
    expect(liveCount).toBe(1)
    expect(readyCount).toBe(1)
  })

  it('surfaces malformed Health payloads as contract failures', async () => {
    server.use(
      http.get(`${base}/api/v1/health/live`, () => HttpResponse.json({ status: 'ok' })),
      http.get(`${base}/api/v1/health/ready`, () => HttpResponse.json(ready)),
    )
    renderStatus()

    expect(
      await screen.findByRole('status', { name: 'Contract validation failed' }),
    ).toBeVisible()
    expect(screen.getByRole('status', { name: 'Available' })).toBeVisible()
  })

  it('shows both initial loading states before delayed responses complete', () => {
    server.use(
      http.get(`${base}/api/v1/health/live`, async () => {
        await delay(100)
        return HttpResponse.json(live)
      }),
      http.get(`${base}/api/v1/health/ready`, async () => {
        await delay(100)
        return HttpResponse.json(ready)
      }),
    )
    renderStatus()

    expect(screen.getByRole('status', { name: 'Checking API' })).toBeVisible()
    expect(screen.getByRole('status', { name: 'Checking database' })).toBeVisible()
  })

  it('marks cached verification stale after a failed manual refresh', async () => {
    let liveCount = 0
    let readyCount = 0
    server.use(
      http.get(`${base}/api/v1/health/live`, () => {
        liveCount += 1
        return liveCount === 1 ? HttpResponse.json(live) : HttpResponse.error()
      }),
      http.get(`${base}/api/v1/health/ready`, () => {
        readyCount += 1
        return HttpResponse.json(ready)
      }),
    )
    renderStatus()
    await screen.findByRole('status', { name: 'Operational' })

    const refresh = screen.getByRole('button', { name: 'Refresh system status' })
    fireEvent.click(refresh)
    fireEvent.click(refresh)

    expect(await screen.findByRole('status', { name: 'API unreachable' })).toBeVisible()
    const card = screen.getByTestId('liveness-card')
    expect(within(card).getByText('Stale verification')).toBeVisible()
    expect(within(card).getByText(/Last verified:/)).toHaveTextContent(
      'Last verified: Operational (stale)',
    )
    expect(screen.getByRole('status', { name: 'Available' })).toBeVisible()
    expect(liveCount).toBe(2)
    expect(readyCount).toBe(2)
  })

  it('reports a client timeout', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    server.use(
      http.get(`${base}/api/v1/health/live`, async () => {
        await delay(60_000)
        return HttpResponse.json(live)
      }),
      http.get(`${base}/api/v1/health/ready`, () => HttpResponse.json(ready)),
    )
    renderStatus()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_001)
    })
    expect(
      await screen.findByRole('status', { name: 'Request timed out' }),
    ).toBeVisible()
  })
})

describe('System Status polling lifecycle', () => {
  it('polls every 30 seconds, pauses while hidden, resumes, and stops after unmount', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let liveCount = 0
    let readyCount = 0
    server.use(
      http.get(`${base}/api/v1/health/live`, () => {
        liveCount += 1
        return HttpResponse.json(live)
      }),
      http.get(`${base}/api/v1/health/ready`, () => {
        readyCount += 1
        return HttpResponse.json(ready)
      }),
    )
    const view = renderStatus()
    await screen.findByRole('status', { name: 'Operational' })
    expect([liveCount, readyCount]).toEqual([1, 1])

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_001)
    })
    expect([liveCount, readyCount]).toEqual([2, 2])

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect([liveCount, readyCount]).toEqual([2, 2])

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect([liveCount, readyCount]).toEqual([3, 3]))

    view.unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect([liveCount, readyCount]).toEqual([3, 3])
  })

  it('stops polling after route navigation and checks again on return', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let healthRequests = 0
    server.use(
      http.get(`${base}/api/v1/health/live`, () => {
        healthRequests += 1
        return HttpResponse.json(live)
      }),
      http.get(`${base}/api/v1/health/ready`, () => {
        healthRequests += 1
        return HttpResponse.json(ready)
      }),
    )
    const { router } = renderApp(['/system-status'])
    await screen.findByRole('status', { name: 'Operational' })
    expect(healthRequests).toBe(2)

    await act(() => router.navigate('/overview'))
    await screen.findByRole('heading', { name: 'Executive Overview' })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(healthRequests).toBe(2)

    await act(() => router.navigate('/system-status'))
    await screen.findByRole('heading', { name: 'System Status' })
    await waitFor(() => expect(healthRequests).toBe(4))
  })
})
