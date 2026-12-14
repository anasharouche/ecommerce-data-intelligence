import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { resolveApiBaseUrl } from '@/api/client/config'
import { ApiClientError } from '@/api/client/errors'
import { requestJson } from '@/api/client/http'
import {
  getCategories,
  getDeliverySatisfaction,
  getLiveness,
  getMlEvaluationSummary,
  getMlLimitations,
  getMlMetadata,
  getMlMonthlyEvaluation,
  getMonthlyDelivery,
  getMonthlyReviews,
  getMonthlySales,
  getOverview,
  getReadiness,
  getSellers,
} from '@/api/endpoints'
import { formatMetric, formatMlRatio } from '@/lib/format'
import { server } from '@/test/server'
import { analyticsFixtures, healthFixtures, mlFixtures } from '@/test/api-fixtures'

const base = 'http://127.0.0.1:8000'

describe('API base URL', () => {
  it('accepts a clean HTTP(S) origin and rejects unsafe variants', () => {
    expect(resolveApiBaseUrl('https://api.example.test/')).toBe(
      'https://api.example.test',
    )
    for (const value of [
      'ftp://api.test',
      'http://user:pass@api.test',
      'http://api.test/base',
      'http://api.test/#x',
    ]) {
      expect(() => resolveApiBaseUrl(value)).toThrow()
    }
  })
})

describe('typed endpoint inventory', () => {
  const endpoints = [
    ['/api/v1/analytics/overview', () => getOverview()],
    ['/api/v1/analytics/sales/monthly', () => getMonthlySales()],
    ['/api/v1/analytics/categories', () => getCategories()],
    ['/api/v1/analytics/sellers', () => getSellers()],
    ['/api/v1/analytics/delivery/monthly', () => getMonthlyDelivery()],
    ['/api/v1/analytics/reviews/monthly', () => getMonthlyReviews()],
    ['/api/v1/analytics/delivery-satisfaction', () => getDeliverySatisfaction()],
    ['/api/v1/ml/metadata', () => getMlMetadata()],
    ['/api/v1/ml/evaluation/summary', () => getMlEvaluationSummary()],
    ['/api/v1/ml/evaluation/monthly', () => getMlMonthlyEvaluation()],
    ['/api/v1/ml/limitations', () => getMlLimitations()],
  ] as const

  const successes = [
    ['/api/v1/analytics/overview', () => getOverview(), analyticsFixtures.overview],
    [
      '/api/v1/analytics/sales/monthly',
      () => getMonthlySales(),
      analyticsFixtures.sales,
    ],
    [
      '/api/v1/analytics/categories',
      () => getCategories(),
      analyticsFixtures.categories,
    ],
    ['/api/v1/analytics/sellers', () => getSellers(), analyticsFixtures.sellers],
    [
      '/api/v1/analytics/delivery/monthly',
      () => getMonthlyDelivery(),
      analyticsFixtures.delivery,
    ],
    [
      '/api/v1/analytics/reviews/monthly',
      () => getMonthlyReviews(),
      analyticsFixtures.reviews,
    ],
    [
      '/api/v1/analytics/delivery-satisfaction',
      () => getDeliverySatisfaction(),
      analyticsFixtures.deliverySatisfaction,
    ],
    ['/api/v1/ml/metadata', () => getMlMetadata(), mlFixtures.metadata],
    [
      '/api/v1/ml/evaluation/summary',
      () => getMlEvaluationSummary(),
      mlFixtures.summary,
    ],
    [
      '/api/v1/ml/evaluation/monthly',
      () => getMlMonthlyEvaluation(),
      mlFixtures.monthly,
    ],
    ['/api/v1/ml/limitations', () => getMlLimitations(), mlFixtures.limitations],
    ['/api/v1/health/live', () => getLiveness(), healthFixtures.live],
    ['/api/v1/health/ready', () => getReadiness(), healthFixtures.ready],
  ] as const

  it.each(successes)(
    'validates the complete GET success envelope for %s',
    async (path, call, fixture) => {
      let method = ''
      server.use(
        http.get(`${base}${path}`, ({ request }) => {
          method = request.method
          return HttpResponse.json(fixture)
        }),
      )
      const result = await call()
      expect(method).toBe('GET')
      expect(result.data).toEqual(fixture)
      expect(result.transport.status).toBe(200)
    },
  )

  it.each(endpoints)(
    'uses GET %s and rejects an invalid success payload',
    async (path, call) => {
      let method = ''
      server.use(
        http.get(`${base}${path}`, ({ request }) => {
          method = request.method
          return HttpResponse.json({})
        }),
      )
      await expect(call()).rejects.toMatchObject({ kind: 'contract' })
      expect(method).toBe('GET')
    },
  )

  it('encodes query parameters and omits undefined values', async () => {
    let query = ''
    server.use(
      http.get(`${base}/api/v1/analytics/categories`, ({ request }) => {
        query = new URL(request.url).search
        return HttpResponse.json({})
      }),
    )
    await expect(
      getCategories({
        limit: 10,
        offset: 2,
        sort_by: 'category_name',
        sort_order: 'asc',
      }),
    ).rejects.toBeInstanceOf(ApiClientError)
    expect(query).toBe('?limit=10&offset=2&sort_by=category_name&sort_order=asc')
  })

  it('rejects invalid query parameters before Fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const invalidCalls = [
      () => getCategories({ limit: 0 }),
      () => getCategories({ limit: 101 }),
      () => getCategories({ sort_by: 'delay_rate' as never }),
      () => getSellers({ offset: -1 }),
      () => getSellers({ sort_by: 'category_name' as never }),
      () => getMonthlySales({ start_date: '2018-02-30' }),
      () => getMonthlyDelivery({ start_date: '2018-08-01', end_date: '2018-05-01' }),
    ]
    for (const call of invalidCalls) {
      expect(call).toThrowError(ApiClientError)
      try {
        call()
      } catch (error) {
        expect(error).toMatchObject({ kind: 'parameter', retryable: false })
      }
    }
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('accepts boundary pagination, endpoint sort allowlists, and real date ranges', async () => {
    const observed: string[] = []
    server.use(
      http.get(`${base}/api/v1/analytics/categories`, ({ request }) => {
        observed.push(new URL(request.url).search)
        return HttpResponse.json({})
      }),
      http.get(`${base}/api/v1/analytics/sellers`, ({ request }) => {
        observed.push(new URL(request.url).search)
        return HttpResponse.json({})
      }),
      http.get(`${base}/api/v1/analytics/sales/monthly`, ({ request }) => {
        observed.push(new URL(request.url).search)
        return HttpResponse.json({})
      }),
    )
    await expect(
      getCategories({
        limit: 1,
        offset: 0,
        sort_by: 'category_name',
        sort_order: 'asc',
      }),
    ).rejects.toMatchObject({ kind: 'contract' })
    await expect(
      getSellers({ limit: 100, offset: 0, sort_by: 'delay_rate', sort_order: 'desc' }),
    ).rejects.toMatchObject({ kind: 'contract' })
    await expect(
      getMonthlySales({ start_date: '2018-01-31', end_date: '2018-02-01' }),
    ).rejects.toMatchObject({ kind: 'contract' })
    expect(observed).toEqual([
      '?limit=1&offset=0&sort_by=category_name&sort_order=asc',
      '?limit=100&offset=0&sort_by=delay_rate&sort_order=desc',
      '?start_date=2018-01-31&end_date=2018-02-01',
    ])
  })
})

describe('transport behavior', () => {
  it('never sends an ML request whose signal is already aborted', async () => {
    const respond = vi.fn(() => HttpResponse.json(mlFixtures.metadata))
    server.use(http.get(`${base}/api/v1/ml/metadata`, respond))
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    await expect(getMlMetadata(AbortSignal.abort())).rejects.toMatchObject({
      kind: 'cancelled',
      retryable: false,
    })
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(respond).not.toHaveBeenCalled()
  })

  it('classifies an ML network failure without a response', async () => {
    server.use(http.get(`${base}/api/v1/ml/limitations`, () => HttpResponse.error()))

    await expect(getMlLimitations()).rejects.toMatchObject({
      kind: 'network',
      retryable: true,
    })
  })

  it('classifies an ML response body timeout at the endpoint deadline', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      let bodyStarted!: () => void
      const readBody = new Promise<void>((resolve) => {
        bodyStarted = resolve
      })
      server.use(
        http.get(`${base}/api/v1/ml/limitations`, () => {
          const stream = new ReadableStream<Uint8Array>({
            start: bodyStarted,
          })
          return new HttpResponse(stream, {
            headers: { 'Content-Type': 'application/json' },
          })
        }),
      )

      const result = getMlLimitations()
      const assertion = expect(result).rejects.toMatchObject({
        kind: 'timeout',
        retryable: true,
      })
      await readBody
      await vi.advanceTimersByTimeAsync(10_000)
      await assertion
    } finally {
      vi.useRealTimers()
    }
  })

  it('preserves numeric ML formatting inputs and rejects null or missing metrics', async () => {
    const fixture = mlFixtures.summary
    const metric = 0.123456
    const respond = vi
      .fn()
      .mockReturnValueOnce({ average_precision: metric, ece: 0 })
      .mockReturnValueOnce({ average_precision: null })
      .mockReturnValueOnce({ average_precision: undefined })
    server.use(
      http.get(`${base}/api/v1/ml/evaluation/summary`, () =>
        HttpResponse.json({
          ...fixture,
          data: {
            ...fixture.data,
            global_metrics: { ...fixture.data.global_metrics, ...respond() },
          },
        }),
      ),
    )

    const {
      data: { data },
    } = await getMlEvaluationSummary()
    expect(data.global_metrics.average_precision).toBe(metric)
    expect(data.global_metrics.ece).toBe(0)
    expect(formatMetric(data.global_metrics.average_precision, 6)).toBe('0.123456')
    expect(formatMlRatio(data.population.prevalence)).toBe('10.00%')
    await expect(getMlEvaluationSummary()).rejects.toMatchObject({ kind: 'contract' })
    await expect(getMlEvaluationSummary()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('validates liveness and readiness-specific 503 as explicit results', async () => {
    server.use(
      http.get(`${base}/api/v1/health/live`, () =>
        HttpResponse.json({ status: 'ok', service: 'api', version: '0.1.0' }),
      ),
      http.get(`${base}/api/v1/health/ready`, () =>
        HttpResponse.json(
          { status: 'not_ready', database: 'unavailable' },
          { status: 503 },
        ),
      ),
    )
    await expect(getLiveness()).resolves.toMatchObject({
      data: { status: 'ok' },
      transport: { status: 200 },
    })
    await expect(getReadiness()).resolves.toMatchObject({
      data: { status: 'not_ready' },
      transport: { status: 503 },
    })
  })

  it('preserves body and header request IDs with body ID as the public ID', async () => {
    server.use(
      http.get(`${base}/api/v1/analytics/overview`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'ANALYTICS_DATA_UNAVAILABLE',
              message: 'Unavailable',
              request_id: 'body-id',
            },
          },
          { status: 503, headers: { 'X-Request-ID': 'header-id' } },
        ),
      ),
    )
    await expect(getOverview()).rejects.toMatchObject({
      kind: 'http',
      requestId: 'body-id',
      headerRequestId: 'header-id',
      status: 503,
    })
  })

  it('classifies malformed JSON, network failure, cancellation, and timeout', async () => {
    server.use(
      http.get(
        `${base}/bad-json`,
        () =>
          new HttpResponse('<html>', {
            status: 500,
            headers: { 'Content-Type': 'text/html' },
          }),
      ),
    )
    await expect(
      requestJson({
        path: '/bad-json',
        schema: z.object({ ok: z.literal(true) }),
        timeoutMs: 100,
      }),
    ).rejects.toMatchObject({ kind: 'invalid-response' })
    server.use(http.get(`${base}/network`, () => HttpResponse.error()))
    await expect(
      requestJson({ path: '/network', schema: z.object({}), timeoutMs: 100 }),
    ).rejects.toMatchObject({ kind: 'network' })
    const controller = new AbortController()
    controller.abort()
    server.use(http.get(`${base}/cancel`, () => HttpResponse.error()))
    await expect(
      requestJson({
        path: '/cancel',
        schema: z.object({}),
        timeoutMs: 100,
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ kind: 'cancelled' })
    server.use(
      http.get(`${base}/slow`, async () => {
        await delay(50)
        return HttpResponse.json({ ok: true })
      }),
    )
    await expect(
      requestJson({
        path: '/slow',
        schema: z.object({ ok: z.literal(true) }),
        timeoutMs: 5,
      }),
    ).rejects.toMatchObject({ kind: 'timeout' })
  })
})
