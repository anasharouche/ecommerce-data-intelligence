import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'

import { createApiQueryClient } from '@/api/query-client'
import { apiKeys } from '@/api/query-keys'
import { ThemeProvider } from '@/app/theme/ThemeProvider'
import { mlFixtures } from '@/test/api-fixtures'
import { server } from '@/test/server'

import { MlInsightsPage } from './MlInsightsPage'
import { MlMetricCard } from './MlMetricCard'
import { displayMonthlyValue } from './monthly-values'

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
    http.get(`${mlBase}/evaluation/monthly`, () => {
      requests.push('monthly')
      return HttpResponse.json(mlFixtures.monthly)
    }),
    http.get(`${mlBase}/limitations`, () => {
      requests.push('limitations')
      return HttpResponse.json(mlFixtures.limitations)
    }),
  )
  return requests
}

function renderPage() {
  const client = createApiQueryClient()
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <MlInsightsPage />
        </ThemeProvider>
      </QueryClientProvider>,
    ),
  }
}

const overviewRegion = () =>
  within(screen.getByRole('region', { name: 'Historical overview' }))
const metadataRegion = () =>
  within(screen.getByRole('region', { name: 'Historical experiment metadata' }))
const limitationsRegion = () =>
  within(screen.getByRole('region', { name: 'Published limitations and warnings' }))

it('renders the historical overview and each summary metric using only the authorized resources', async () => {
  const requests = successfulHandlers()
  renderPage()

  expect(
    await overviewRegion().findByText(mlFixtures.metadata.data.model.version),
  ).toBeVisible()
  expect(overviewRegion().getByText('GO — historical procedure only')).toBeVisible()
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
  await screen.findByRole('table', { name: 'Monthly historical evaluation metrics' })
  await limitationsRegion().findByText('Synthetic holdout prohibition.')
  expect(requests.sort()).toEqual(['limitations', 'metadata', 'monthly', 'summary'])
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
      await overviewRegion().findByText(mlFixtures.metadata.data.model.version),
    ).toBeVisible()
    expect(
      await screen.findByText('The response did not match the approved API contract.'),
    ).toBeVisible()
    expect(screen.queryByLabelText('Average precision')).not.toBeInTheDocument()
    expect(await metadataRegion().findByText('Not available')).toBeVisible()
    expect(
      metadataRegion().queryByText('2018-05-01 – 2018-09-01'),
    ).not.toBeInTheDocument()
  },
)

it('displays metrics when the overview request fails', async () => {
  successfulHandlers()
  server.use(http.get(`${mlBase}/metadata`, testUnavailable))
  renderPage()
  expect(await screen.findByLabelText('Average precision')).toBeVisible()
  expect(await overviewRegion().findByText('Data unavailable')).toBeVisible()
  expect(screen.getByText('Historical experimental evidence only')).toBeVisible()
})

it('keeps valid stale metrics after a failed refresh without refetching metadata', async () => {
  const requests = successfulHandlers()
  const user = userEvent.setup()
  renderPage()
  expect(await screen.findByLabelText('Average precision')).toBeVisible()
  expect(
    await overviewRegion().findByText(mlFixtures.metadata.data.model.version),
  ).toBeVisible()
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
  expect(requests.sort()).toEqual(['limitations', 'metadata', 'monthly', 'summary'])
  expect(failedRequests).toBe(2)
})

it('shows independent loading and cancels all in-flight requests on unmount', async () => {
  const signals: AbortSignal[] = []
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  server.use(
    ...(
      ['metadata', 'evaluation/summary', 'evaluation/monthly', 'limitations'] as const
    ).map((path) =>
      http.get(`${mlBase}/${path}`, async ({ request }) => {
        signals.push(request.signal)
        await held
        return HttpResponse.json(
          path === 'metadata'
            ? mlFixtures.metadata
            : path === 'evaluation/summary'
              ? mlFixtures.summary
              : path === 'evaluation/monthly'
                ? mlFixtures.monthly
                : mlFixtures.limitations,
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
    expect(
      screen.getByRole('status', { name: 'Loading Monthly evaluations' }),
    ).toBeVisible()
    await waitFor(() => expect(signals).toHaveLength(4))
    page.unmount()
    await waitFor(() => expect(signals.every((signal) => signal.aborted)).toBe(true))
  } finally {
    release()
  }
})

it('renders four chronological rows with exact metrics and no periodic monthly refresh', async () => {
  successfulHandlers()
  server.use(
    http.get(`${mlBase}/evaluation/monthly`, () =>
      HttpResponse.json({
        ...mlFixtures.monthly,
        data: mlFixtures.monthly.data.map((row, index) =>
          index === 0
            ? {
                ...row,
                total_orders: 12_345,
                delayed_orders: 0,
                prevalence: 0.00123456,
                average_precision: 0.123456,
                top_10_percent: { ...row.top_10_percent, lift: 2.123456 },
              }
            : row,
        ),
      }),
    ),
  )
  const { client } = renderPage()
  const table = within(
    await screen.findByRole('table', { name: 'Monthly historical evaluation metrics' }),
  )
  expect(table.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
    '2018-05',
    '2018-06',
    '2018-07',
    '2018-08',
  ])
  const first = within(table.getAllByRole('row')[1]!)
  expect(first.getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
    '12,345',
    '0',
    '0.123456%',
    '0.123456',
    '0.6',
    '0.1',
    '0.1',
    '1',
    '1',
    '100%',
    '100%',
    '2.123456×',
  ])
  expect(
    client.getQueryCache().find({ queryKey: apiKeys.ml.monthly(), exact: true })
      ?.options,
  ).toMatchObject({ refetchInterval: false })
  expect(displayMonthlyValue(null, 'percent')).toBe('Not available')
  expect(displayMonthlyValue(undefined, 'lift')).toBe('Not available')
  expect(displayMonthlyValue(0, 'percent')).toBe('0%')
})

it.each([
  ['empty', []],
  ['null metric', mlFixtures.monthly.data.map((row) => ({ ...row, prevalence: null }))],
  [
    'missing metric',
    mlFixtures.monthly.data.map((row) => ({ ...row, roc_auc: undefined })),
  ],
])(
  'rejects %s monthly data without hiding the overview or scientific restrictions',
  async (_name, data) => {
    successfulHandlers()
    server.use(
      http.get(`${mlBase}/evaluation/monthly`, () =>
        HttpResponse.json({ ...mlFixtures.monthly, data }),
      ),
    )
    renderPage()
    expect(
      await screen.findByText('The response did not match the approved API contract.'),
    ).toBeVisible()
    expect(
      screen.queryByRole('table', { name: 'Monthly historical evaluation metrics' }),
    ).not.toBeInTheDocument()
    expect(
      await overviewRegion().findByText(mlFixtures.metadata.data.model.version),
    ).toBeVisible()
    expect(screen.getByText('Production Readiness: NO-GO')).toBeVisible()
    expect(screen.getByText('Generalization: NO-GO')).toBeVisible()
  },
)

it('retains the monthly table when an HTTP refresh fails and leaves other queries alone', async () => {
  const requests = successfulHandlers()
  const user = userEvent.setup()
  renderPage()
  const table = await screen.findByRole('table', {
    name: 'Monthly historical evaluation metrics',
  })
  expect(await screen.findByLabelText('Average precision')).toBeVisible()
  expect(
    await overviewRegion().findByText(mlFixtures.metadata.data.model.version),
  ).toBeVisible()
  server.use(
    http.get(`${mlBase}/evaluation/monthly`, () =>
      HttpResponse.json(
        {
          error: {
            code: 'HTTP_500',
            message: 'Synthetic monthly failure',
            request_id: 'test-monthly',
          },
        },
        { status: 500 },
      ),
    ),
  )
  await user.click(screen.getByRole('button', { name: 'Refresh Monthly evaluations' }))
  expect(await screen.findByText('Refresh failed')).toBeVisible()
  expect(table).toBeVisible()
  expect(requests.sort()).toEqual(['limitations', 'metadata', 'monthly', 'summary'])
})

it('shows the published metadata, populated fields and canonical notices without inventing a dataset name', async () => {
  const requests = successfulHandlers()
  const user = userEvent.setup()
  renderPage()
  const metadata = metadataRegion()
  expect(await metadata.findByText('LogisticRegression')).toBeVisible()
  expect(metadata.getByText('strict_v1.0.0')).toBeVisible()
  expect(await metadata.findByText('2018-05-01 – 2018-09-01')).toBeVisible()
  expect(metadata.queryByText('Dataset name')).not.toBeInTheDocument()
  await user.click(metadata.getByText('Objective, populations and historical policy'))
  expect(metadata.getByText('Excluded orders').closest('div')).toHaveTextContent('0')
  await user.click(metadata.getByText('Feature contract and published provenance'))
  expect(metadata.getByText('customer_latitude').closest('li')).toHaveTextContent(
    'Float64 · Nullable',
  )
  const notices = limitationsRegion()
  expect(await notices.findByText('Synthetic holdout prohibition.')).toBeVisible()
  await user.click(notices.getByText('Canonical warnings'))
  expect(
    notices.getByText(mlFixtures.limitations.meta.warnings[0]!.message),
  ).toBeVisible()
  expect(requests.sort()).toEqual(['limitations', 'metadata', 'monthly', 'summary'])
})

it.each([{ algorithm: undefined }, { algorithm: null }])(
  'rejects an absent or null required metadata property while leaving governance visible: %j',
  async (modelOverride) => {
    successfulHandlers()
    const fixture = mlFixtures.metadata
    server.use(
      http.get(`${mlBase}/metadata`, () =>
        HttpResponse.json({
          ...fixture,
          data: { ...fixture.data, model: { ...fixture.data.model, ...modelOverride } },
        }),
      ),
    )
    renderPage()
    expect(
      await metadataRegion().findByText(
        'The response did not match the approved API contract.',
      ),
    ).toBeVisible()
    expect(metadataRegion().queryByText('Algorithm')).not.toBeInTheDocument()
    expect(
      await limitationsRegion().findByText('Synthetic holdout prohibition.'),
    ).toBeVisible()
    expect(screen.getByText('Generalization: NO-GO')).toBeVisible()
  },
)

it('shows all six restrictions when the API fails and keeps the errors local', async () => {
  server.use(
    http.get(`${mlBase}/*`, () =>
      HttpResponse.json(
        {
          error: {
            code: 'HTTP_500',
            message: 'Synthetic outage',
            request_id: 'offline',
          },
        },
        { status: 500 },
      ),
    ),
  )
  renderPage()
  expect(await metadataRegion().findByText('Data unavailable')).toBeVisible()
  expect(await limitationsRegion().findByText('Data unavailable')).toBeVisible()
  const governance = within(
    screen.getByRole('region', { name: 'ML Governance & Limitations' }),
  )
  for (const [label, value] of [
    ['Generalization', 'NO-GO'],
    ['Production Readiness', 'NO-GO'],
    ['Experimental evaluation', 'GO — historical procedure only'],
    ['Final holdout', 'Locked'],
    ['Inference', 'Disabled'],
    ['Operational use', 'Prohibited'],
  ] as const) {
    expect(
      governance.getByText(label, { exact: true }).closest('div'),
    ).toHaveTextContent(value)
  }
})

it('keeps each last verified response visible after its own refresh fails', async () => {
  const requests = successfulHandlers()
  const user = userEvent.setup()
  renderPage()
  expect(await metadataRegion().findByText('LogisticRegression')).toBeVisible()
  expect(
    await limitationsRegion().findByText('Synthetic holdout prohibition.'),
  ).toBeVisible()
  let metadataFailures = 0
  let limitationsFailures = 0
  const failure = () =>
    HttpResponse.json(
      {
        error: {
          code: 'HTTP_500',
          message: 'Synthetic refresh failure',
          request_id: 'stale',
        },
      },
      { status: 500 },
    )
  server.use(
    http.get(`${mlBase}/metadata`, () => {
      metadataFailures += 1
      return failure()
    }),
    http.get(`${mlBase}/limitations`, () => {
      limitationsFailures += 1
      return failure()
    }),
  )
  await user.click(
    metadataRegion().getByRole('button', { name: /Refresh Historical experiment/ }),
  )
  expect(await metadataRegion().findByText('Refresh failed')).toBeVisible()
  expect(metadataRegion().getByText('LogisticRegression')).toBeVisible()
  expect(
    overviewRegion().getByText(mlFixtures.metadata.data.model.version),
  ).toBeVisible()
  expect(limitationsFailures).toBe(0)
  await user.click(
    limitationsRegion().getByRole('button', { name: /Refresh Published limitations/ }),
  )
  expect(await limitationsRegion().findByText('Refresh failed')).toBeVisible()
  expect(limitationsRegion().getByText('Synthetic holdout prohibition.')).toBeVisible()
  expect(metadataFailures).toBe(1)
  expect(limitationsFailures).toBe(1)
  expect(requests.sort()).toEqual(['limitations', 'metadata', 'monthly', 'summary'])
})
