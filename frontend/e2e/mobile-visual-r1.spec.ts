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
  'mission-e1-r1',
)
mkdirSync(evidenceDirectory, { recursive: true })

const sellerId = '00000000000000000000000000000000'

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await installAnalyticsFixtures(page)
})

test('keeps Overview category ticks readable with compact visual labels', async ({
  page,
}) => {
  for (const [width, theme] of [
    [360, 'light'],
    [768, 'dark'],
    [1024, 'light'],
    [1440, 'dark'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript((value) => localStorage.setItem('edi-theme', value), theme)
    await page.goto('/overview')
    await expect(
      page.getByRole('heading', { name: 'Executive Overview' }),
    ).toBeVisible()
    const ranking = page
      .getByRole('heading', { name: 'Top 10 Categories' })
      .locator('xpath=ancestor::*[@data-slot="card"]')
    await ranking.getByText('View chart data').click()
    await expect(ranking.getByText('R$ 1,200,000.12')).toBeVisible()
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.screenshot({
      path: join(evidenceDirectory, `after-overview-${width}-${theme}.png`),
      fullPage: true,
    })
  }
})

test('renders compact mobile seller labels while preserving complete identifiers', async ({
  page,
}) => {
  for (const [width, theme] of [
    [360, 'light'],
    [768, 'dark'],
    [1024, 'light'],
    [1440, 'dark'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript((value) => localStorage.setItem('edi-theme', value), theme)
    await page.goto('/sellers')
    await expect(page.getByRole('heading', { name: 'Seller Analytics' })).toBeVisible()
    const table = page.getByRole('table', { name: 'Seller performance details' })
    await expect(table).toBeVisible()
    await expect(table.getByText(sellerId)).toBeVisible()

    const ranking = page
      .getByRole('heading', { name: 'Top 10 Sellers by Sales' })
      .locator('xpath=ancestor::*[@data-slot="card"]')
    await ranking.getByText('View chart data').click()
    await expect(ranking.getByText(sellerId)).toBeVisible()
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.screenshot({
      path: join(evidenceDirectory, `after-sellers-${width}-${theme}.png`),
      fullPage: true,
    })
  }

  await page.setViewportSize({ width: 360, height: 900 })
  await page.goto('/sellers')
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  await expect(page.getByRole('heading', { name: 'Seller Analytics' })).toBeVisible()
  await page.getByLabel('Sort by').focus()
  await expect(page.getByLabel('Sort by')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Direction')).toBeFocused()
  await page.screenshot({
    path: join(evidenceDirectory, 'after-sellers-360-200-text.png'),
    fullPage: true,
  })
})

test('separates mobile category ticks and Monthly Orders legend without losing exact values', async ({
  page,
}) => {
  for (const [width, theme] of [
    [360, 'dark'],
    [768, 'light'],
    [1024, 'dark'],
    [1440, 'light'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript((value) => localStorage.setItem('edi-theme', value), theme)
    await page.goto('/sales')
    await expect(page.getByRole('heading', { name: 'Sales & Products' })).toBeVisible()
    await expect(
      page.getByRole('table', { name: 'Category sales details' }),
    ).toBeVisible()

    const ranking = page
      .getByRole('heading', { name: 'Top Categories by Sales' })
      .locator('xpath=ancestor::*[@data-slot="card"]')
    await ranking.getByText('View chart data').click()
    await expect(ranking.getByText('R$ 1,200,000.12')).toBeVisible()
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.screenshot({
      path: join(evidenceDirectory, `after-sales-${width}-${theme}.png`),
      fullPage: true,
    })
  }

  await page.setViewportSize({ width: 360, height: 900 })
  await page.goto('/sales')
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  await expect(page.getByRole('heading', { name: 'Monthly Orders' })).toBeVisible()
  await page.getByLabel('Sort by').focus()
  await expect(page.getByLabel('Sort by')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Direction')).toBeFocused()
  await page.screenshot({
    path: join(evidenceDirectory, 'after-sales-360-200-text.png'),
    fullPage: true,
  })
})
