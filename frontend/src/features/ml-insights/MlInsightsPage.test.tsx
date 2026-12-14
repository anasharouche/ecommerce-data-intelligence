import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'

import { createApiQueryClient } from '@/api/query-client'
import { mlFixtures } from '@/test/api-fixtures'
import { server } from '@/test/server'

import { MlInsightsPage } from './MlInsightsPage'
import { MlMetricCard } from './MlMetricCard'

const mlBase = 'http://127.0.0.1:8000/api/v1/ml'
const testUnavailable = () =>
  HttpResponse.json(
    {
      error: {
        code: 'ML_INSIGHTS_UNAVAILABLE',
        message: 'Synthetic outage',
        request_id: 'test-ml',
      },
    },
    { status: 503 },
  )

function successfulHandlers() {
  const requests: string[] = []
  server.use(
    http.get(`${mlBase}/metadata`, () => {
      requests.push('metadata')
      return HttpResponse.json(mlFixtures.metadata)
    }),
    http.get(`${mlBase}/evaluation/summary`, () => {
      requests.push('summary')
      return HttpResponse.json(mlFixtures.summary)
    }),
  )
  return requests
}

function renderPage() {
  const client = createApiQueryClient()
  return render(
    <QueryClientProvider client={client}>
      <MlInsightsPage />
    </QueryClientProvider>,
  )
}

it('renders the historical overview and each summary metric using only two resources', async () => {
  const requests = successfulHandlers()
  renderPage()

  expect(await screen.findByText(mlFixtures.metadata.data.model.version)).toBeVisible()
  expect(screen.getByText('GO — historical procedure only')).toBeVisible()
  expect(await screen.findByText(/May 2018 – Aug 2018/)).toBeVisible()
  expect(screen.getByText('Historical experimental evidence only')).toBeVisible()
  expect(screen.getByText('Production Readiness: NO-GO')).toBeVisible()
  expect(screen.getByText('Generalization: NO-GO')).toBeVisible()
  for (const [label, value] of [
    ['Evaluated orders', '10'],
    ['Delayed orders', '1'],
    ['On-time orders', '9'],
    ['Delay prevalence', '10.0000%'],
    ['Average precision', '0.200000'],
    ['ROC AUC', '0.600000'],
    ['Brier score', '0.100000'],
    ['Log loss', '1.200000'],
    ['Expected calibration error (ECE)', '0.100000'],
    ['Orders selected', '4'],
    ['Selection rate', '40.0000%'],
    ['True positives', '1'],
    ['False positives', '3'],
    ['False negatives', '0'],
    ['Top 10% precision', '25.0000%'],
    ['Top 10% recall', '100.0000%'],
    ['Top 10% lift', '2.500000×'],
  ]) {
    expect(within(screen.getByLabelText(label!)).getByText(value!)).toBeVisible()
  }
  expect(requests.sort()).toEqual(['metadata', 'summary'])
})

it('preserves zero, missing values, and precision in reusable cards without inventing API values', () => {
  render(
    <>
      <MlMetricCard label="Zero" value={0} kind="ratio" />
      <MlMetricCard label="Missing" value={undefined} kind="score" />
      <MlMetricCard label="Null" value={null} kind="score" />
      <MlMetricCard label="Signed display input" value={-1.23456789} kind="score" />
    </>,
  )
  expect(within(screen.getByLabelText('Zero')).getByText('0.0000%')).toBeVisible()
  expect(
    within(screen.getByLabelText('Missing')).getByText('Not available'),
  ).toBeVisible()
  expect(within(screen.getByLabelText('Null')).getByText('Not available')).toBeVisible()
  expect(screen.getByText('-1.234568')).toBeVisible()
  expect(screen.getByText('Source score: -1.23456789')).toBeInTheDocument()
})

it.each([
  {},
  { ...mlFixtures.summary.data.global_metrics, average_precision: null },
  { ...mlFixtures.summary.data.global_metrics, average_precision: -0.2 },
])(
  'keeps the overview visible when the summary response is invalid: %j',
  async (global_metrics) => {
    successfulHandlers()
    server.use(
      http.get(`${mlBase}/evaluation/summary`, () =>
        HttpResponse.json({
          ...mlFixtures.summary,
          data: { ...mlFixtures.summary.data, global_metrics },
        }),
      ),
    )
    renderPage()
    expect(
      await screen.findByText(mlFixtures.metadata.data.model.version),
    ).toBeVisible()
    expect(
      await screen.findByText('The response did not match the approved API contract.'),
    ).toBeVisible()
    expect(screen.queryByLabelText('Average precision')).not.toBeInTheDocument()
  },
)

it('displays metrics when the overview request fails', async () => {
  successfulHandlers()
  server.use(http.get(`${mlBase}/metadata`, testUnavailable))
  renderPage()
  expect(await screen.findByLabelText('Average precision')).toBeVisible()
  expect(await screen.findByText('Data unavailable')).toBeVisible()
  expect(screen.getByText('Historical experimental evidence only')).toBeVisible()
})

it('keeps valid stale metrics after a failed refresh without refetching metadata', async () => {
  const requests = successfulHandlers()
  const user = userEvent.setup()
  renderPage()
  expect(await screen.findByLabelText('Average precision')).toBeVisible()
  expect(await screen.findByText(mlFixtures.metadata.data.model.version)).toBeVisible()
  let failedRequests = 0
  server.use(
    http.get(`${mlBase}/evaluation/summary`, () => {
      failedRequests += 1
      return testUnavailable()
    }),
  )
  await user.click(screen.getByRole('button', { name: 'Refresh Evaluation metrics' }))
  expect(await screen.findByText('Refresh failed')).toBeVisible()
  expect(screen.getByLabelText('Average precision')).toBeVisible()
  expect(requests.sort()).toEqual(['metadata', 'summary'])
  expect(failedRequests).toBe(2)
})

it('shows independent loading and cancels both in-flight requests on unmount', async () => {
  const signals: AbortSignal[] = []
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  server.use(
    ...(['metadata', 'evaluation/summary'] as const).map((path) =>
      http.get(`${mlBase}/${path}`, async ({ request }) => {
        signals.push(request.signal)
        await held
        return HttpResponse.json(
          path === 'metadata' ? mlFixtures.metadata : mlFixtures.summary,
        )
      }),
    ),
  )
  const page = renderPage()
  try {
    expect(
      screen.getByRole('status', { name: 'Loading Historical overview' }),
    ).toBeVisible()
    expect(
      screen.getByRole('status', { name: 'Loading Evaluation metrics' }),
    ).toBeVisible()
    await waitFor(() => expect(signals).toHaveLength(2))
    page.unmount()
    await waitFor(() => expect(signals.every((signal) => signal.aborted)).toBe(true))
  } finally {
    release()
  }
})
