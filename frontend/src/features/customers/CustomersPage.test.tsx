import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type {
  CustomerSatisfactionResponse,
  DeliverySatisfactionResponse,
} from '@/api/contracts/types'
import { analyticsFixtures } from '@/test/api-fixtures'
import { renderApp } from '@/test/renderApp'
import { server } from '@/test/server'

const base = 'http://127.0.0.1:8000'
const overview = {
  ...analyticsFixtures.overview,
  data: {
    ...analyticsFixtures.overview.data,
    total_reviews: 1000,
    avg_review_score: '4.123456789',
    satisfaction_rate: '75.5000',
  },
}
const reviewRows: CustomerSatisfactionResponse['data'] = [
  {
    review_month: '2018-01-01',
    total_reviews: 3,
    reviewed_orders: 2,
    positive_reviews: 2,
    neutral_reviews: 1,
    negative_reviews: 0,
    avg_review_score: '4.333333333',
    avg_response_days: '1.25',
    reviews_with_message: 1,
    reviews_for_delayed_orders: 1,
    reviews_for_on_time_orders: 2,
    satisfaction_rate: '66.666666667',
    dissatisfaction_rate: '0',
    message_rate: '33.333333333',
  },
  {
    review_month: '2018-02-01',
    total_reviews: 1,
    reviewed_orders: 1,
    positive_reviews: 0,
    neutral_reviews: 0,
    negative_reviews: 1,
    avg_review_score: null,
    avg_response_days: null,
    reviews_with_message: 0,
    reviews_for_delayed_orders: 1,
    reviews_for_on_time_orders: 0,
    satisfaction_rate: '0',
    dissatisfaction_rate: '100',
    message_rate: '0',
  },
]
const deliveryRows: DeliverySatisfactionResponse['data'] = [
  {
    delivery_status: 'delayed',
    total_reviews: 3,
    reviewed_orders: 2,
    avg_review_score: '2.500000001',
    positive_reviews: 1,
    negative_reviews: 2,
    satisfaction_rate: '33.333333333',
    dissatisfaction_rate: '66.666666667',
  },
  {
    delivery_status: 'on_time',
    total_reviews: 5,
    reviewed_orders: 4,
    avg_review_score: '4.800000001',
    positive_reviews: 5,
    negative_reviews: 0,
    satisfaction_rate: '100',
    dissatisfaction_rate: '0',
  },
  {
    delivery_status: 'unknown',
    total_reviews: 0,
    reviewed_orders: 0,
    avg_review_score: null,
    positive_reviews: 0,
    negative_reviews: 0,
    satisfaction_rate: null,
    dissatisfaction_rate: null,
  },
]

function monthlyResponse(url: URL, data = reviewRows) {
  return HttpResponse.json({
    data,
    meta: {
      ...analyticsFixtures.reviews.meta,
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
    http.get(`${base}/api/v1/analytics/reviews/monthly`, ({ request }) => {
      const url = new URL(request.url)
      requests.push(url)
      return monthlyResponse(url)
    }),
    http.get(`${base}/api/v1/analytics/delivery-satisfaction`, ({ request }) => {
      requests.push(new URL(request.url))
      return HttpResponse.json({
        data: deliveryRows,
        meta: analyticsFixtures.deliverySatisfaction.meta,
      })
    }),
  )
}

describe('Customer Experience integration', () => {
  it('maps global, monthly and delivery-satisfaction fields with approved semantics', async () => {
    const requests: URL[] = []
    installHandlers(requests)
    renderApp(['/customers'])

    expect(await screen.findByText('1,000', {}, { timeout: 5_000 })).toBeVisible()
    expect(screen.getByText('4.12')).toBeVisible()
    expect(screen.getByText('75.50%')).toBeVisible()

    const summary = screen
      .getByRole('heading', { name: 'Filtered Review Summary' })
      .closest('[data-slot="card"]')
    expect(await within(summary as HTMLElement).findByText('50.00%')).toBeVisible()
    expect(within(summary as HTMLElement).getByText('4')).toBeVisible()
    expect(within(summary as HTMLElement).getByText('3')).toBeVisible()
    expect(
      within(summary as HTMLElement).queryByText('33.33%', { exact: true }),
    ).toBeNull()

    const sentiment = screen
      .getByRole('heading', { name: 'Review Sentiment Counts' })
      .closest('[data-slot="card"]')
    fireEvent.click(within(sentiment as HTMLElement).getByText('View chart data'))
    expect(
      within(sentiment as HTMLElement).getByText('2 positive; 1 neutral; 0 negative'),
    ).toBeVisible()
    expect(screen.queryByText(/1 star|2 star|3 star|4 star|5 star/i)).toBeNull()

    const comparison = screen
      .getByRole('heading', { name: 'Delivery Satisfaction Comparison' })
      .closest('[data-slot="card"]')
    expect(
      within(comparison as HTMLElement).getByText(/does not establish/i),
    ).toBeVisible()
    fireEvent.click(within(comparison as HTMLElement).getByText('View chart data'))
    const table = within(comparison as HTMLElement).getByRole('table', {
      name: 'Delivery satisfaction exact values',
    })
    expect(within(table).getByText('Delayed')).toBeVisible()
    expect(within(table).getByText('On time')).toBeVisible()
    expect(within(table).getByText('Unknown')).toBeVisible()
    expect(within(table).getAllByText('Not available')).toHaveLength(3)
    expect(within(table).getAllByText('0').length).toBeGreaterThan(0)

    await waitFor(() => expect(requests).toHaveLength(3))
  })

  it('isolates the review-month filter and cancels superseded monthly requests', async () => {
    const requests: URL[] = []
    let aborted = false
    installHandlers(requests)
    server.use(
      http.get(`${base}/api/v1/analytics/reviews/monthly`, async ({ request }) => {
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
    renderApp(['/customers'])
    await screen.findByText('1,000', {}, { timeout: 5_000 })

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
    expect(
      requests.filter((url) => url.pathname.endsWith('/delivery-satisfaction')),
    ).toHaveLength(1)
  }, 10_000)

  it('returns unavailable for a zero review denominator and preserves null versus zero', async () => {
    installHandlers()
    server.use(
      http.get(`${base}/api/v1/analytics/reviews/monthly`, ({ request }) =>
        monthlyResponse(new URL(request.url), [
          {
            ...reviewRows[0]!,
            total_reviews: 0,
            reviewed_orders: 0,
            positive_reviews: 0,
            neutral_reviews: 0,
            negative_reviews: 0,
            satisfaction_rate: null,
            dissatisfaction_rate: '0',
            avg_review_score: null,
          },
        ]),
      ),
    )
    renderApp(['/customers'])

    const summary = (
      await screen.findByRole(
        'heading',
        { name: 'Filtered Review Summary' },
        { timeout: 5_000 },
      )
    ).closest('[data-slot="card"]')
    expect(
      await within(summary as HTMLElement).findByText('Not available'),
    ).toBeVisible()

    const satisfaction = screen
      .getByRole('heading', { name: 'Satisfaction Trend' })
      .closest('[data-slot="card"]')
    fireEvent.click(within(satisfaction as HTMLElement).getByText('View chart data'))
    expect(
      within(satisfaction as HTMLElement).getByText(
        'Not available satisfied; 0.00% dissatisfied',
      ),
    ).toBeVisible()
  })

  it('keeps global and delivery comparison available through monthly loading and empty states', async () => {
    installHandlers()
    server.use(
      http.get(`${base}/api/v1/analytics/reviews/monthly`, async ({ request }) => {
        await delay(150)
        return monthlyResponse(new URL(request.url), [])
      }),
    )
    renderApp(['/customers'])

    expect(await screen.findByText('1,000', {}, { timeout: 5_000 })).toBeVisible()
    expect(screen.getByText('Loading filtered review summary')).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Delivery Satisfaction Comparison' }),
    ).toBeVisible()
    expect(await screen.findAllByText('No data available')).toHaveLength(5)
    expect(screen.getByText('1,000')).toBeVisible()
  })

  it('isolates monthly contract errors with request IDs', async () => {
    installHandlers()
    server.use(
      http.get(`${base}/api/v1/analytics/reviews/monthly`, () =>
        HttpResponse.json(
          { data: [{ review_month: 'invalid' }], meta: analyticsFixtures.reviews.meta },
          { headers: { 'X-Request-ID': 'reviews-invalid' } },
        ),
      ),
    )
    renderApp(['/customers'])

    expect(await screen.findByText('1,000', {}, { timeout: 5_000 })).toBeVisible()
    expect(
      await screen.findAllByText(
        'The response did not match the approved API contract.',
      ),
    ).toHaveLength(5)
    fireEvent.click(screen.getAllByText('Technical details')[0] as HTMLElement)
    expect(screen.getAllByText('Request ID: reviews-invalid')[0]).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Delivery Satisfaction Comparison' }),
    ).toBeVisible()
  })

  it('retains monthly data after a failed refresh', async () => {
    installHandlers()
    let requests = 0
    server.use(
      http.get(`${base}/api/v1/analytics/reviews/monthly`, ({ request }) => {
        requests += 1
        if (requests > 1) {
          return HttpResponse.json(
            {
              data: [{ review_month: 'invalid' }],
              meta: analyticsFixtures.reviews.meta,
            },
            { headers: { 'X-Request-ID': 'reviews-refresh-invalid' } },
          )
        }
        return monthlyResponse(new URL(request.url))
      }),
    )
    renderApp(['/customers'])
    expect(await screen.findByText('50.00%', {}, { timeout: 5_000 })).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Refresh monthly reviews' }))

    expect(await screen.findAllByText('Refresh failed')).toHaveLength(5)
    expect(
      screen.getAllByText(/Previously loaded data is still displayed/),
    ).toHaveLength(5)
    expect(screen.getByText('50.00%')).toBeVisible()
  }, 10_000)

  it('retains the delivery comparison after its independent refresh fails', async () => {
    installHandlers()
    let requests = 0
    server.use(
      http.get(`${base}/api/v1/analytics/delivery-satisfaction`, () => {
        requests += 1
        if (requests > 1) {
          return HttpResponse.json(
            { data: [{ delivery_status: 'invalid' }] },
            { headers: { 'X-Request-ID': 'comparison-refresh-invalid' } },
          )
        }
        return HttpResponse.json({
          data: deliveryRows,
          meta: analyticsFixtures.deliverySatisfaction.meta,
        })
      }),
    )
    renderApp(['/customers'])
    await screen.findByRole('heading', { name: 'Delivery Satisfaction Comparison' })

    fireEvent.click(screen.getByRole('button', { name: 'Refresh comparison' }))

    expect(await screen.findByText('Refresh failed')).toBeVisible()
    expect(screen.getByText(/Previously loaded data is still displayed/)).toBeVisible()
    const comparison = screen
      .getByRole('heading', { name: 'Delivery Satisfaction Comparison' })
      .closest('[data-slot="card"]')
    fireEvent.click(within(comparison as HTMLElement).getByText('View chart data'))
    expect(
      within(comparison as HTMLElement).getByRole('table', {
        name: 'Delivery satisfaction exact values',
      }),
    ).toBeVisible()
  }, 10_000)
})
