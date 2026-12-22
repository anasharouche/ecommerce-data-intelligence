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
  'mission-d3',
)
mkdirSync(evidenceDirectory, { recursive: true })

test.beforeEach(async ({ page }) => installAnalyticsFixtures(page))

test('isolates customer requests and keeps all-time data outside the review-month filter', async ({
  page,
}) => {
  const requests: URL[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/v1/analytics/')) requests.push(url)
  })

  await page.goto('/customers')
  await expect(page.getByText('99,224')).toBeVisible()
  const summary = page
    .getByRole('heading', { name: 'Filtered Review Summary' })
    .locator('xpath=ancestor::*[@data-slot="card"]')
  await expect(summary.getByText('50.00%', { exact: true })).toBeVisible()
  await expect
    .poll(
      () => new Set(requests.map((url) => `${url.pathname}?${url.searchParams}`)).size,
    )
    .toBe(3)
  expect(new Set(requests.map((url) => url.pathname))).toEqual(
    new Set([
      '/api/v1/analytics/overview',
      '/api/v1/analytics/reviews/monthly',
      '/api/v1/analytics/delivery-satisfaction',
    ]),
  )

  const comparison = page
    .getByRole('heading', { name: 'Delivery Satisfaction Comparison' })
    .locator('xpath=ancestor::*[@data-slot="card"]')
  await comparison.getByText('View chart data').click()
  await expect(
    comparison.getByRole('table', { name: 'Delivery satisfaction exact values' }),
  ).toBeVisible()
  await expect(comparison.getByText(/does not establish.*caused/i)).toBeVisible()

  await page.getByLabel('Start month').fill('2018-01')
  await page.getByLabel('End month').fill('2018-01')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect
    .poll(() =>
      requests.some(
        (url) =>
          url.pathname.endsWith('/reviews/monthly') &&
          url.searchParams.get('start_date') === '2018-01-01' &&
          url.searchParams.get('end_date') === '2018-01-01',
      ),
    )
    .toBe(true)
  await expect(summary.getByText('66.67%', { exact: true })).toBeVisible()
  await expect(page.getByText('99,224')).toBeVisible()
  expect(
    new Set(
      requests
        .filter(
          (url) =>
            url.pathname.endsWith('/overview') ||
            url.pathname.endsWith('/delivery-satisfaction'),
        )
        .map((url) => url.toString()),
    ).size,
  ).toBe(2)
})

test('passes customer responsive, theme, keyboard and Axe checks with screenshots', async ({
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
    await page.goto('/customers')
    await expect(
      page.getByRole('heading', { name: 'Customer Experience' }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Delivery Satisfaction Comparison' }),
    ).toBeVisible()
    await page.waitForTimeout(300)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
    await page.screenshot({
      path: join(evidenceDirectory, `customers-${width}-${theme}.png`),
      fullPage: true,
    })
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/customers')
  await page.getByLabel('Start month').focus()
  await expect(page.getByLabel('Start month')).toBeFocused()
  await page.getByLabel('End month').focus()
  await expect(page.getByLabel('End month')).toBeFocused()
  await page.getByRole('button', { name: 'Apply' }).focus()
  await expect(page.getByRole('button', { name: 'Apply' })).toBeFocused()
  await page.keyboard.press('Enter')
})
