import { isCancelledError, QueryObserver } from '@tanstack/react-query'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiClientError } from '@/api/client/errors'
import { apiKeys } from '@/api/query-keys'
import {
  createApiQueryClient,
  shouldRetryAnalytics,
  shouldRetryMl,
} from '@/api/query-client'
import {
  categoriesQueryOptions,
  livenessQueryOptions,
  mlLimitationsQueryOptions,
  mlMetadataQueryOptions,
  mlMonthlyQueryOptions,
  mlSummaryQueryOptions,
  monthlySalesQueryOptions,
  overviewQueryOptions,
  readinessQueryOptions,
} from '@/api/query-options'
import { server } from '@/test/server'
import { analyticsFixtures, healthFixtures, mlFixtures } from '@/test/api-fixtures'

const base = 'http://127.0.0.1:8000'
const clients: ReturnType<typeof createApiQueryClient>[] = []
const makeClient = () => {
  const value = createApiQueryClient()
  clients.push(value)
  return value
}
afterEach(() => {
  clients.splice(0).forEach((value) => value.clear())
  vi.restoreAllMocks()
})

describe('query keys and policies', () => {
  it('normalizes equivalent parameters and separates filters', () => {
    expect(apiKeys.analytics.categories()).toEqual(
      apiKeys.analytics.categories({
        limit: 20,
        offset: 0,
        sort_by: 'total_sales',
        sort_order: 'desc',
      }),
    )
    expect(apiKeys.analytics.categories({ limit: 10 })).not.toEqual(
      apiKeys.analytics.categories({ limit: 20 }),
    )
  })
  it('exposes resource policies without polling', () => {
    expect(overviewQueryOptions()).toMatchObject({
      staleTime: 60_000,
      gcTime: 900_000,
      refetchOnWindowFocus: false,
    })
    expect(mlMetadataQueryOptions()).toMatchObject({
      staleTime: 86_400_000,
      gcTime: 86_400_000,
    })
    expect(livenessQueryOptions()).toMatchObject({
      staleTime: 0,
      gcTime: 60_000,
      retry: false,
      refetchInterval: false,
    })
  })
  it('exposes the approved retry predicates', () => {
    const timeout = new ApiClientError('timeout', { kind: 'timeout', retryable: true })
    expect(shouldRetryAnalytics(0, timeout)).toBe(true)
    expect(shouldRetryAnalytics(1, timeout)).toBe(false)
    expect(
      shouldRetryMl(
        0,
        new ApiClientError('down', { kind: 'http', status: 503, retryable: true }),
      ),
    ).toBe(true)
  })
  it('reuses a fresh cache entry', async () => {
    const client = makeClient()
    const queryFn = vi.fn(async () => 'value')
    await client.fetchQuery({ queryKey: ['synthetic'], queryFn, staleTime: 60_000 })
    await client.fetchQuery({ queryKey: ['synthetic'], queryFn, staleTime: 60_000 })
    expect(queryFn).toHaveBeenCalledTimes(1)
  })
})

describe('stale results and cancellation', () => {
  it('isolates out-of-order responses by parameter key', async () => {
    const client = makeClient()
    let releaseA!: () => void
    let releaseB!: () => void
    const gateA = new Promise<void>((resolve) => {
      releaseA = resolve
    })
    const gateB = new Promise<void>((resolve) => {
      releaseB = resolve
    })
    server.use(
      http.get(`${base}/api/v1/analytics/sales/monthly`, async ({ request }) => {
        const startDate = new URL(request.url).searchParams.get('start_date')
        await (startDate === '2018-01-01' ? gateA : gateB)
        return HttpResponse.json({
          ...analyticsFixtures.sales,
          meta: { ...analyticsFixtures.sales.meta, start_date: startDate },
        })
      }),
    )
    const filterA = { start_date: '2018-01-01' }
    const filterB = { start_date: '2018-02-01' }
    const a = client.fetchQuery({ ...monthlySalesQueryOptions(filterA), retryDelay: 0 })
    const observer = new QueryObserver(client, {
      ...monthlySalesQueryOptions(filterB),
      retryDelay: 0,
    })
    const unsubscribe = observer.subscribe(() => undefined)
    releaseB()
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data?.data.meta.start_date).toBe(
        filterB.start_date,
      ),
    )
    releaseA()
    await a
    expect(observer.getCurrentResult().data?.data.meta.start_date).toBe(
      filterB.start_date,
    )
    expect(client.getQueryData(apiKeys.analytics.monthlySales(filterB))).toMatchObject({
      data: { meta: { start_date: filterB.start_date } },
    })
    expect(client.getQueryData(apiKeys.analytics.monthlySales(filterA))).toMatchObject({
      data: { meta: { start_date: filterA.start_date } },
    })
    unsubscribe()
  })
  it('cancels an inactive observer request when parameters change', async () => {
    const client = makeClient()
    let aborted = false
    let firstRequestCount = 0
    const actualFetch = globalThis.fetch
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input)
      if (url.includes('/analytics/categories') && url.includes('limit=10')) {
        init?.signal?.addEventListener(
          'abort',
          () => {
            aborted = true
          },
          { once: true },
        )
      }
      return actualFetch(input, init)
    })
    server.use(
      http.get(`${base}/api/v1/analytics/categories`, async ({ request }) => {
        const limit = Number(new URL(request.url).searchParams.get('limit'))
        if (limit === 10) {
          firstRequestCount += 1
          await delay(100)
        }
        return HttpResponse.json({
          ...analyticsFixtures.categories,
          meta: { ...analyticsFixtures.categories.meta, limit },
        })
      }),
    )
    const observer = new QueryObserver(client, {
      ...categoriesQueryOptions({ limit: 10 }),
      retryDelay: 0,
    })
    const unsubscribe = observer.subscribe(() => undefined)
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().fetchStatus).toBe('fetching'),
    )
    observer.setOptions({ ...categoriesQueryOptions({ limit: 20 }), retryDelay: 0 })
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data?.data.meta.limit).toBe(20),
    )
    expect(aborted).toBe(true)
    expect(firstRequestCount).toBe(1)
    expect(observer.getCurrentResult().error).toBeNull()
    unsubscribe()
  })
})

describe('historical ML queries', () => {
  it('caches each real ML resource separately and inherits the no-polling policy', async () => {
    const client = makeClient()
    const resources = [
      ['metadata', mlFixtures.metadata],
      ['evaluation/summary', mlFixtures.summary],
      ['evaluation/monthly', mlFixtures.monthly],
      ['limitations', mlFixtures.limitations],
    ] as const
    const requests: string[] = []
    server.use(
      ...resources.map(([path, fixture]) =>
        http.get(`${base}/api/v1/ml/${path}`, () => {
          requests.push(path)
          return HttpResponse.json(fixture)
        }),
      ),
    )
    const metadata = mlMetadataQueryOptions()
    const summary = mlSummaryQueryOptions()
    const monthly = mlMonthlyQueryOptions()
    const limitations = mlLimitationsQueryOptions()
    const fetchResources = () =>
      Promise.all([
        client.fetchQuery(metadata),
        client.fetchQuery(summary),
        client.fetchQuery(monthly),
        client.fetchQuery(limitations),
      ])

    await fetchResources()
    const cached = await fetchResources()
    expect(requests.sort()).toEqual(resources.map(([path]) => path).sort())
    expect(cached.map((response) => response.data)).toEqual(
      resources.map(([, fixture]) => fixture),
    )
    const cache = client.getQueryCache().findAll()
    expect(cache.map((query) => query.queryKey)).toEqual([
      ['ml', 'metadata'],
      ['ml', 'evaluation-summary'],
      ['ml', 'evaluation-monthly'],
      ['ml', 'limitations'],
    ])
    for (const query of cache) {
      expect(query.options).toMatchObject({
        refetchInterval: false,
        refetchOnWindowFocus: false,
      })
    }
  })

  it('cancels a real ML transport when its query is cancelled', async () => {
    const client = makeClient()
    let requestSignal: AbortSignal | null | undefined
    let release!: () => void
    let started!: () => void
    const requestStarted = new Promise<void>((resolve) => {
      started = resolve
    })
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    server.use(
      http.get(`${base}/api/v1/ml/evaluation/monthly`, async ({ request }) => {
        requestSignal = request.signal
        started()
        await held
        return HttpResponse.json(mlFixtures.monthly)
      }),
    )
    const options = mlMonthlyQueryOptions()
    const pending = client.fetchQuery(options)
    const rejected = expect(pending.catch(isCancelledError)).resolves.toBe(true)
    try {
      await requestStarted
      await client.cancelQueries({ queryKey: options.queryKey, exact: true })
      await rejected
      expect(requestSignal).toMatchObject({ aborted: true })
      expect(client.getQueryData(options.queryKey)).toBeUndefined()
    } finally {
      release()
    }
  })
})

describe('effective retry policies', () => {
  const error = (status: number, code = 'ANALYTICS_DATA_UNAVAILABLE') =>
    HttpResponse.json(
      { error: { code, message: 'Synthetic failure', request_id: 'id' } },
      { status },
    )
  it.each([
    ['network', () => HttpResponse.error()],
    ['503', () => error(503)],
  ])('retries Analytics %s then succeeds', async (_name, first) => {
    const client = makeClient()
    let count = 0
    server.use(
      http.get(`${base}/api/v1/analytics/overview`, () => {
        count += 1
        return count === 1 ? first() : HttpResponse.json(analyticsFixtures.overview)
      }),
    )
    await client.fetchQuery({ ...overviewQueryOptions(), retryDelay: 0 })
    expect(count).toBe(2)
  })
  it.each([
    [503, 2],
    [422, 1],
  ])('bounds persistent Analytics HTTP %i', async (status, attempts) => {
    const client = makeClient()
    let count = 0
    server.use(
      http.get(`${base}/api/v1/analytics/overview`, () => {
        count += 1
        return error(status, status === 422 ? 'VALIDATION_ERROR' : undefined)
      }),
    )
    await expect(
      client.fetchQuery({ ...overviewQueryOptions(), retryDelay: 0 }),
    ).rejects.toBeInstanceOf(ApiClientError)
    expect(count).toBe(attempts)
  })
  it('does not retry schema failures', async () => {
    const client = makeClient()
    let count = 0
    server.use(
      http.get(`${base}/api/v1/analytics/overview`, () => {
        count += 1
        return HttpResponse.json({})
      }),
    )
    await expect(
      client.fetchQuery({ ...overviewQueryOptions(), retryDelay: 0 }),
    ).rejects.toMatchObject({ kind: 'contract' })
    expect(count).toBe(1)
  })
  it.each([
    [404, 1],
    [503, 2],
    [500, 1],
  ])('applies ML HTTP %i policy', async (status, attempts) => {
    const client = makeClient()
    let count = 0
    server.use(
      http.get(`${base}/api/v1/ml/metadata`, () => {
        count += 1
        if (status === 503 && count === 2) return HttpResponse.json(mlFixtures.metadata)
        return error(
          status,
          status === 503 ? 'ML_INSIGHTS_UNAVAILABLE' : `HTTP_${status}`,
        )
      }),
    )
    const promise = client.fetchQuery({ ...mlMetadataQueryOptions(), retryDelay: 0 })
    if (status === 503) await promise
    else
      await expect(promise).rejects.toMatchObject({
        kind: 'http',
        status,
        code: `HTTP_${status}`,
        retryable: status >= 500,
      })
    expect(count).toBe(attempts)
  })
  it('bounds a persistent ML 503 to two total attempts', async () => {
    const client = makeClient()
    let count = 0
    server.use(
      http.get(`${base}/api/v1/ml/metadata`, () => {
        count += 1
        return error(503, 'ML_INSIGHTS_UNAVAILABLE')
      }),
    )
    await expect(
      client.fetchQuery({ ...mlMetadataQueryOptions(), retryDelay: 0 }),
    ).rejects.toMatchObject({
      kind: 'http',
      status: 503,
      code: 'ML_INSIGHTS_UNAVAILABLE',
      retryable: true,
    })
    expect(count).toBe(2)
  })
  it('does not retry Health and accepts readiness 503', async () => {
    const client = makeClient()
    let count = 0
    server.use(
      http.get(`${base}/api/v1/health/live`, () => {
        count += 1
        return HttpResponse.error()
      }),
    )
    await expect(
      client.fetchQuery({ ...livenessQueryOptions(), retryDelay: 0 }),
    ).rejects.toBeDefined()
    expect(count).toBe(1)
    server.use(
      http.get(`${base}/api/v1/health/ready`, () =>
        HttpResponse.json(healthFixtures.unavailable, { status: 503 }),
      ),
    )
    expect(
      (await client.fetchQuery({ ...readinessQueryOptions(), retryDelay: 0 })).transport
        .status,
    ).toBe(503)
  })
  it('retries timeout once and cancellation never', async () => {
    const client = makeClient()
    const analyticsRetry = overviewQueryOptions().retry
    const mlRetry = mlMetadataQueryOptions().retry
    if (analyticsRetry === undefined || mlRetry === undefined) {
      throw new Error('Expected explicit resource retry policies')
    }
    const timeoutFn = vi
      .fn()
      .mockRejectedValue(
        new ApiClientError('timeout', { kind: 'timeout', retryable: true }),
      )
    await expect(
      client.fetchQuery({
        queryKey: ['synthetic', 'analytics-timeout'],
        queryFn: timeoutFn,
        retry: analyticsRetry,
        retryDelay: 0,
      }),
    ).rejects.toBeDefined()
    expect(timeoutFn).toHaveBeenCalledTimes(2)
    const mlTimeoutFn = vi
      .fn()
      .mockRejectedValue(
        new ApiClientError('timeout', { kind: 'timeout', retryable: true }),
      )
    await expect(
      client.fetchQuery({
        queryKey: ['synthetic', 'ml-timeout'],
        queryFn: mlTimeoutFn,
        retry: mlRetry,
        retryDelay: 0,
      }),
    ).rejects.toBeDefined()
    expect(mlTimeoutFn).toHaveBeenCalledTimes(2)
    const cancelledFn = vi
      .fn()
      .mockRejectedValue(new ApiClientError('cancelled', { kind: 'cancelled' }))
    await expect(
      client.fetchQuery({
        queryKey: ['synthetic', 'cancelled'],
        queryFn: cancelledFn,
        retry: analyticsRetry,
        retryDelay: 0,
      }),
    ).rejects.toBeDefined()
    expect(cancelledFn).toHaveBeenCalledTimes(1)
  })
})
