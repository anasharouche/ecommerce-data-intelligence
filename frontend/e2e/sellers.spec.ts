import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { installAnalyticsFixtures } from './analytics-fixtures'

const evidenceDirectory = join(
  process.env.LOCALAPPDATA ?? '.',
  'Temp',
  'phase_7_6_analytics',
  'screenshots',
  'mission-d1',
)
mkdirSync(evidenceDirectory, { recursive: true })

test.beforeEach(async ({ page }) => installAnalyticsFixtures(page))

test('isolates seller requests and exercises server controls, local search and CSV', async ({
  page,
}) => {
  const requests: URL[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/v1/analytics/')) requests.push(url)
  })

  await page.goto('/sellers')
  await expect(
    page.getByRole('table', { name: 'Seller performance details' }),
  ).toBeVisible()
  await expect
    .poll(
      () => new Set(requests.map((url) => `${url.pathname}?${url.searchParams}`)).size,
    )
    .toBe(2)
  expect(new Set(requests.map((url) => url.pathname))).toEqual(
    new Set(['/api/v1/analytics/sellers']),
  )
  expect(
    requests.map(
      (url) => `${url.searchParams.get('limit')}:${url.searchParams.get('offset')}`,
    ),
  ).toEqual(expect.arrayContaining(['10:0', '20:0']))

  await page.getByLabel('Sort by').selectOption('seller_id')
  await expect
    .poll(() => requests.some((url) => url.searchParams.get('sort_by') === 'seller_id'))
    .toBe(true)
  const requestsBeforeSearch = requests.length
  await page.getByLabel('Search loaded rows').fill('SUM')
  await expect(page.getByText('1 matching loaded row(s)')).toBeVisible()
  expect(requests).toHaveLength(requestsBeforeSearch)

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export loaded rows (1)' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('sellers-1-1.csv')
  const path = await download.path()
  expect(path).not.toBeNull()
  const csv = readFileSync(path as string, 'utf8')
  expect(csv).toContain("' =SUM(1,1)")
  expect(csv).toContain('1099.123456790')
  expect(csv).not.toContain('00000000000000000000000000000002')

  await page.getByLabel('Search loaded rows').fill('')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect
    .poll(() => requests.some((url) => url.searchParams.get('offset') === '20'))
    .toBe(true)
  await expect(page.getByText('Loaded rows 1–20')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()
})

test('passes seller responsive, theme, keyboard and Axe checks with screenshots', async ({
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
    await page.goto('/sellers')
    await expect(page.getByRole('heading', { name: 'Seller Analytics' })).toBeVisible()
    await expect(
      page.getByRole('table', { name: 'Seller performance details' }),
    ).toBeVisible()
    await page.waitForTimeout(300)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
    await page.screenshot({
      path: join(evidenceDirectory, `sellers-${width}-${theme}.png`),
      fullPage: true,
    })
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/sellers')
  await page.getByLabel('Sort by').focus()
  await expect(page.getByLabel('Sort by')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Direction')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Search loaded rows')).toBeFocused()
})
