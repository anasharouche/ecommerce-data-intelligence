import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { installAnalyticsFixtures } from './analytics-fixtures'

const evidenceDirectory =
  process.env.PHASE_7_6_EVIDENCE_DIR ??
  join(
    process.env.LOCALAPPDATA ?? '.',
    'Temp',
    'phase_7_6_analytics',
    'screenshots',
    'mission-c',
  )
mkdirSync(evidenceDirectory, { recursive: true })

test.beforeEach(async ({ page }) => installAnalyticsFixtures(page))

test('isolates route requests and exercises filters, server controls and CSV export', async ({
  page,
}) => {
  const requests: URL[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/v1/analytics/')) requests.push(url)
  })

  await page.goto('/overview')
  await expect(page.getByText('R$ 15,843,553.24')).toBeVisible()
  await expect
    .poll(
      () => new Set(requests.map((url) => `${url.pathname}?${url.searchParams}`)).size,
    )
    .toBe(3)
  expect([...new Set(requests.map((url) => url.pathname))].sort()).toEqual([
    '/api/v1/analytics/categories',
    '/api/v1/analytics/overview',
    '/api/v1/analytics/sales/monthly',
  ])
  await page.getByLabel('Start month').fill('2018-01')
  await page.getByLabel('End month').fill('2018-02')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect
    .poll(
      () =>
        new Set(
          requests
            .filter((url) => url.pathname.endsWith('/sales/monthly'))
            .map((url) => url.search),
        ).size,
    )
    .toBe(2)
  expect(
    requests.some((url) => url.searchParams.get('start_date') === '2018-01-01'),
  ).toBe(true)

  requests.splice(0)
  await page.goto('/sales')
  await expect(
    page.getByRole('table', { name: 'Category sales details' }),
  ).toBeVisible()
  await expect
    .poll(
      () => new Set(requests.map((url) => `${url.pathname}?${url.searchParams}`)).size,
    )
    .toBe(5)
  expect(
    new Set(
      requests
        .filter((url) => url.pathname.endsWith('/categories'))
        .map((url) => url.search),
    ).size,
  ).toBe(3)

  await page.getByLabel('Sort by').selectOption('category_name')
  await expect
    .poll(() =>
      requests.some(
        (url) =>
          url.searchParams.get('limit') === '20' &&
          url.searchParams.get('sort_by') === 'category_name',
      ),
    )
    .toBe(true)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect
    .poll(() => requests.some((url) => url.searchParams.get('offset') === '20'))
    .toBe(true)
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export loaded rows (20)' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('categories-1-20.csv')
  const path = await download.path()
  expect(path).not.toBeNull()
  const csv = readFileSync(path as string, 'utf8')
  expect(csv).toContain("'=formula-safe-export")
  expect(csv).toContain('1200000.123456790')
})

test('passes representative keyboard, theme, Axe and responsive checks with screenshots', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [width, route, theme] of [
    [1440, '/overview', 'light'],
    [1024, '/overview', 'dark'],
    [768, '/sales', 'dark'],
    [360, '/sales', 'light'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript((value) => localStorage.setItem('edi-theme', value), theme)
    await page.goto(route)
    await expect(
      page.getByRole('heading', {
        name: route === '/overview' ? 'Executive Overview' : 'Sales & Products',
      }),
    ).toBeVisible()
    await page.waitForTimeout(350)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
    await page.screenshot({
      path: join(evidenceDirectory, `${route.slice(1)}-${width}-${theme}.png`),
      fullPage: true,
    })
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/sales')
  await page.getByLabel('Sort by').focus()
  await expect(page.getByLabel('Sort by')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Direction')).toBeFocused()
})
