import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { installAnalyticsFixtures } from './analytics-fixtures'
import { installMlFixtures } from './ml-fixtures'

const evidenceDirectory =
  process.env.PHASE_7_4_EVIDENCE_DIR ??
  join(tmpdir(), 'phase_7_4_frontend_foundation', 'screenshots')

mkdirSync(evidenceDirectory, { recursive: true })

const unexpectedRequests = new WeakMap<Page, string[]>()
const healthRequestsAllowed = new WeakSet<Page>()
const mlRequestsAllowed = new WeakSet<Page>()

async function allowMl(page: Page) {
  await installMlFixtures(page)
  mlRequestsAllowed.add(page)
}

test.beforeEach(async ({ page }) => {
  await page.route(
    (url) => url.port === '8000' || url.pathname.startsWith('/api/'),
    (route) => route.abort('blockedbyclient'),
  )
  await installAnalyticsFixtures(page)
  const requests: string[] = []
  unexpectedRequests.set(page, requests)
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.port === '8000' || url.pathname.startsWith('/api/')) {
      requests.push(request.url())
    }
  })
})

test.afterEach(async ({ page }) => {
  const requests = unexpectedRequests.get(page) ?? []
  const unexpected = requests.filter((request) => {
    const path = new URL(request).pathname
    if (path.startsWith('/api/v1/analytics/')) return false
    if (
      healthRequestsAllowed.has(page) &&
      ['/api/v1/health/live', '/api/v1/health/ready'].includes(path)
    )
      return false
    return !(
      mlRequestsAllowed.has(page) &&
      [
        '/api/v1/ml/metadata',
        '/api/v1/ml/evaluation/summary',
        '/api/v1/ml/evaluation/monthly',
        '/api/v1/ml/limitations',
      ].includes(path)
    )
  })
  expect(
    unexpected,
    'Only explicitly authorized application requests are allowed',
  ).toEqual([])
})

test('serves all seven direct routes and redirects the root', async ({ page }) => {
  const implementedRoutes = [
    ['/overview', 'Executive Overview'],
    ['/sales', 'Sales & Products'],
  ] as const
  const placeholderRoutes = [
    ['/sellers', 'Seller Analytics'],
    ['/delivery', 'Delivery Analytics'],
    ['/customers', 'Customer Experience'],
    ['/ml-insights', 'Historical ML Insights'],
  ] as const

  await page.goto('/')
  await expect(page).toHaveURL(/\/overview$/)

  for (const [path, title] of implementedRoutes) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByText('Data integration not yet implemented')).toHaveCount(0)
  }

  for (const [path, title] of placeholderRoutes) {
    if (path === '/ml-insights') await allowMl(page)
    await page.goto(path)
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    if (path === '/ml-insights') {
      await expect(
        page.getByRole('heading', { name: 'Evaluation metrics' }),
      ).toBeVisible()
      await expect(page.getByLabel('Average precision')).toBeVisible()
    } else {
      await expect(page.getByText('Data integration not yet implemented')).toBeVisible()
    }
  }

  healthRequestsAllowed.add(page)
  await page.goto('/system-status')
  await expect(page.getByRole('heading', { name: 'System Status' })).toBeVisible()
  await expect(page.getByRole('status', { name: 'API unreachable' })).toBeVisible()
  await expect(
    page.getByRole('status', { name: 'Database status unknown' }),
  ).toBeVisible()
  const healthPaths = (unexpectedRequests.get(page) ?? [])
    .map((request) => new URL(request).pathname)
    .filter((path) => path.startsWith('/api/v1/health/'))
  expect(new Set(healthPaths)).toEqual(
    new Set(['/api/v1/health/live', '/api/v1/health/ready']),
  )
})

test('supports browser history and the Not Found route', async ({ page }) => {
  await page.goto('/overview')
  await page.getByRole('link', { name: 'Sales & Products' }).click()
  await expect(page).toHaveURL(/\/sales$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/overview$/)
  await page.goForward()
  await expect(page).toHaveURL(/\/sales$/)

  await page.goto('/missing-route')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})

test('supports desktop collapse and accessible mobile drawer behavior', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/overview')
  const shell = page.locator('.app-grid')
  const desktopSidebar = page.getByTestId('desktop-sidebar')
  const mobileTrigger = page.getByRole('button', { name: 'Open navigation menu' })
  await expect(shell).toHaveAttribute('data-collapsed', 'false')
  await expect(desktopSidebar).toBeVisible()
  expect((await desktopSidebar.boundingBox())?.width).toBe(264)

  await page.setViewportSize({ width: 1024, height: 900 })
  await expect(desktopSidebar).toBeVisible()
  await expect(mobileTrigger).toBeHidden()
  await expect
    .poll(async () => Math.round((await desktopSidebar.boundingBox())?.width ?? 0))
    .toBe(72)

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect(shell).toHaveAttribute('data-collapsed', 'true')

  await page.setViewportSize({ width: 768, height: 900 })
  await expect(desktopSidebar).toBeHidden()
  await expect(mobileTrigger).toBeVisible()
  await mobileTrigger.focus()
  await mobileTrigger.click()
  const dialog = page.getByRole('dialog', { name: 'Navigation' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(mobileTrigger).toBeFocused()

  await page.setViewportSize({ width: 360, height: 800 })
  await expect(mobileTrigger).toBeVisible()
  await mobileTrigger.click()
  await expect(page.getByTestId('mobile-brand')).toContainText('ECOM DATAINTELLIGENCE')
  await dialog.getByRole('link', { name: 'Sales & Products' }).click()
  await expect(page).toHaveURL(/\/sales$/)
  await expect(dialog).not.toBeVisible()
})

test('switches and persists light, dark and system theme preferences', async ({
  page,
}) => {
  await page.goto('/overview')
  await page.getByRole('button', { name: /Theme preference: system/ }).click()
  await page.getByRole('menuitem', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)

  await page.getByRole('button', { name: /Theme preference: dark/ }).click()
  await page.getByRole('menuitem', { name: 'Light' }).click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)

  await page.getByRole('button', { name: /Theme preference: light/ }).click()
  await page.getByRole('menuitem', { name: 'System' }).click()
  await expect(
    page.getByRole('button', { name: /Theme preference: system/ }),
  ).toBeVisible()
})

test('supports keyboard navigation', async ({ page }) => {
  await page.goto('/overview')
  await expect(page.getByRole('heading', { name: 'Executive Overview' })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused()
  await page.keyboard.press('Enter')
  const main = page.locator('#main-content')
  await expect(main).toBeFocused()
  expect(await main.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe(
    'none',
  )

  const themeButton = page.getByRole('button', { name: /Theme preference/ })
  await themeButton.focus()
  expect(
    await themeButton.evaluate((element) => getComputedStyle(element).outlineWidth),
  ).toBe('2px')
})

test('has no representative axe violations in light, dark, or mobile drawer states', async ({
  page,
}) => {
  await page.goto('/overview')
  await expect(page.getByRole('heading', { name: 'Executive Overview' })).toBeVisible()
  let results = await new AxeBuilder({ page }).analyze()
  expect(results.violations).toEqual([])

  await page.getByRole('button', { name: /Theme preference: system/ }).click()
  await page.getByRole('menuitem', { name: 'Dark' }).click()
  await page.locator('#main-content').focus()
  await page.mouse.move(0, 0)
  await page.waitForTimeout(300)
  results = await new AxeBuilder({ page }).analyze()
  expect(results.violations).toEqual([])

  await page.setViewportSize({ width: 360, height: 800 })
  await page.getByRole('button', { name: 'Open navigation menu' }).click()
  results = await new AxeBuilder({ page }).analyze()
  expect(results.violations).toEqual([])
})

for (const width of [360, 768, 1024, 1440]) {
  test(`avoids horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/overview')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
  })
}

test('keeps essential controls available at 200% text size', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/overview')
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  await expect(page.getByRole('button', { name: /Theme preference/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Executive Overview' })).toBeVisible()
  await page.getByRole('button', { name: 'Open navigation menu' }).click()
  const brand = page.getByTestId('mobile-brand')
  const closeButton = page.getByRole('button', { name: 'Close' })
  await expect(brand).toBeVisible()
  await expect(brand.getByText('ECOM DATA', { exact: true })).toBeVisible()
  await expect(brand.getByText('INTELLIGENCE', { exact: true })).toBeVisible()
  await expect(closeButton).toBeVisible()
  const [brandBox, closeBox] = await Promise.all([
    brand.boundingBox(),
    closeButton.boundingBox(),
  ])
  expect(brandBox).not.toBeNull()
  expect(closeBox).not.toBeNull()
  const overlaps =
    (brandBox?.x ?? 0) < (closeBox?.x ?? 0) + (closeBox?.width ?? 0) &&
    (brandBox?.x ?? 0) + (brandBox?.width ?? 0) > (closeBox?.x ?? 0) &&
    (brandBox?.y ?? 0) < (closeBox?.y ?? 0) + (closeBox?.height ?? 0) &&
    (brandBox?.y ?? 0) + (brandBox?.height ?? 0) > (closeBox?.y ?? 0)
  expect(overlaps).toBe(false)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
})

test('keeps the dark historical ML warning at readable semantic contrast', async ({
  page,
}) => {
  await allowMl(page)
  await page.addInitScript(() => localStorage.setItem('edi-theme', 'dark'))
  await page.goto('/ml-insights')
  const warning = page.getByTestId('ml-warning')
  const contrast = await warning.evaluate((element) => {
    const description = element.querySelector<HTMLElement>(
      '[data-slot="alert-description"]',
    )
    if (!description) throw new Error('ML warning description is missing')

    const parseRgb = (value: string) =>
      value
        .match(/\d+(?:\.\d+)?/g)
        ?.slice(0, 3)
        .map(Number) ?? []
    const luminance = (rgb: number[]) => {
      const channels = rgb.map((value) => {
        const channel = value / 255
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
    }
    const foreground = getComputedStyle(description).color
    const background = getComputedStyle(element).backgroundColor
    const lighter = Math.max(
      luminance(parseRgb(foreground)),
      luminance(parseRgb(background)),
    )
    const darker = Math.min(
      luminance(parseRgb(foreground)),
      luminance(parseRgb(background)),
    )
    return { foreground, background, ratio: (lighter + 0.05) / (darker + 0.05) }
  })

  expect(contrast.foreground).toBe('rgb(253, 230, 138)')
  expect(contrast.background).toBe('rgb(69, 26, 3)')
  expect(contrast.ratio).toBeGreaterThanOrEqual(4.5)
})

test('captures the authorized visual evidence set', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/overview')
  await expect(page.getByRole('heading', { name: 'Executive Overview' })).toBeVisible()
  await page.screenshot({
    path: join(evidenceDirectory, '01-overview-desktop-light.png'),
    fullPage: true,
  })

  await page.getByRole('button', { name: /Theme preference: system/ }).click()
  await page.getByRole('menuitem', { name: 'Dark' }).click()
  await page.locator('#main-content').focus()
  await page.mouse.move(0, 0)
  await page.waitForTimeout(50)
  await page.screenshot({
    path: join(evidenceDirectory, '02-overview-desktop-dark.png'),
    fullPage: true,
  })

  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await page.waitForTimeout(50)
  await page.screenshot({
    path: join(evidenceDirectory, '03-sidebar-collapsed.png'),
    fullPage: true,
  })

  await page.setViewportSize({ width: 768, height: 900 })
  await page.waitForTimeout(50)
  await page.getByRole('button', { name: 'Open navigation menu' }).click()
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible()
  await page.screenshot({
    path: join(evidenceDirectory, '04-tablet-navigation.png'),
    fullPage: true,
  })
  await page.keyboard.press('Escape')

  await page.setViewportSize({ width: 360, height: 800 })
  await page.waitForTimeout(50)
  await page.screenshot({
    path: join(evidenceDirectory, '05-mobile-overview.png'),
    fullPage: true,
  })
  await page.getByRole('button', { name: 'Open navigation menu' }).click()
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible()
  await page.screenshot({
    path: join(evidenceDirectory, '06-mobile-drawer.png'),
    fullPage: true,
  })
  await allowMl(page)
  await page
    .getByRole('dialog', { name: 'Navigation' })
    .getByRole('link', {
      name: 'Historical ML Insights',
    })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Historical ML Insights' }),
  ).toBeVisible()
  await expect(page.getByLabel('Average precision')).toBeVisible()
  await page.screenshot({
    path: join(evidenceDirectory, '07-historical-ml-overview.png'),
    fullPage: true,
  })
})
