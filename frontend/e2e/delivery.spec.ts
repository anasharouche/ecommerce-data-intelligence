import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { installAnalyticsFixtures } from './analytics-fixtures'

const evidenceDirectory = join(
  process.env.LOCALAPPDATA ?? '.',
  'Temp',
  'phase_7_6_analytics',
  'screenshots',
  'mission-d2',
)
mkdirSync(evidenceDirectory, { recursive: true })

test.beforeEach(async ({ page }) => installAnalyticsFixtures(page))

test('isolates delivery requests and keeps global KPIs outside the purchase-month filter', async ({
  page,
}) => {
  const requests: URL[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/v1/analytics/')) requests.push(url)
  })

  await page.goto('/delivery')
  await expect(page.getByText('R$ 15,843,553.24')).toHaveCount(0)
  await expect(page.getByText('99,441')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Filtered Delivery Summary' }),
  ).toBeVisible()
  await expect
    .poll(
      () => new Set(requests.map((url) => `${url.pathname}?${url.searchParams}`)).size,
    )
    .toBe(2)
  expect(new Set(requests.map((url) => url.pathname))).toEqual(
    new Set(['/api/v1/analytics/overview', '/api/v1/analytics/delivery/monthly']),
  )
  await expect(page.getByText('50.00%')).toHaveCount(2)

  const difference = page
    .getByRole('heading', { name: 'Average Delivery Difference' })
    .locator('xpath=ancestor::*[@data-slot="card"]')
  await difference.getByText('View chart data').click()
  await expect(difference.getByText('-2.50 days')).toBeVisible()

  await page.getByLabel('Start month').fill('2018-01')
  await page.getByLabel('End month').fill('2018-01')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect
    .poll(() =>
      requests.some(
        (url) =>
          url.pathname.endsWith('/delivery/monthly') &&
          url.searchParams.get('start_date') === '2018-01-01' &&
          url.searchParams.get('end_date') === '2018-01-01',
      ),
    )
    .toBe(true)
  await expect(page.getByText('33.33%', { exact: true })).toBeVisible()
  await expect(page.getByText('99,441')).toBeVisible()
  expect(
    new Set(
      requests
        .filter((url) => url.pathname.endsWith('/overview'))
        .map((url) => url.toString()),
    ).size,
  ).toBe(1)
})

test('passes delivery responsive, theme, keyboard and Axe checks with screenshots', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [width, theme] of [
    [1440, 'light'],
    [1024, 'dark'],
    [768, 'light'],
    [360, 'dark'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript((value) => localStorage.setItem('edi-theme', value), theme)
    await page.goto('/delivery')
    await expect(
      page.getByRole('heading', { name: 'Delivery Analytics' }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Order and Delivery Volumes' }),
    ).toBeVisible()
    await page.waitForTimeout(300)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
    await page.screenshot({
      path: join(evidenceDirectory, `delivery-${width}-${theme}.png`),
      fullPage: true,
    })
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/delivery')
  await page.getByLabel('Start month').focus()
  await expect(page.getByLabel('Start month')).toBeFocused()
  await page.getByLabel('End month').focus()
  await expect(page.getByLabel('End month')).toBeFocused()
  await page.getByRole('button', { name: 'Apply' }).focus()
  await expect(page.getByRole('button', { name: 'Apply' })).toBeFocused()
  await page.keyboard.press('Enter')
})
