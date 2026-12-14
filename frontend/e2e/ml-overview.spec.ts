import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { installMlFixtures } from './ml-fixtures'

const screenshots = join(
  process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Temp') : tmpdir(),
  'phase_7_6_analytics',
  'screenshots',
  'mission-7-7-c',
)
mkdirSync(screenshots, { recursive: true })

async function expectNoOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1)
}

for (const [width, theme] of [
  [360, 'light'],
  [768, 'dark'],
  [1024, 'light'],
  [1440, 'dark'],
] as const) {
  test(`historical overview at ${width}px in ${theme} mode`, async ({ page }) => {
    const requests = new Set<string>()
    await page.route(
      (url) => url.port === '8000' || url.pathname.startsWith('/api/'),
      (route) => route.abort('blockedbyclient'),
    )
    await installMlFixtures(page)
    page.on('request', (request) => {
      const { pathname, search } = new URL(request.url())
      if (pathname.startsWith('/api/'))
        requests.add(`${request.method()} ${pathname}${search}`)
    })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript((value) => localStorage.setItem('edi-theme', value), theme)
    await page.goto('/ml-insights')

    await expect(
      page.getByRole('heading', { name: 'Historical ML Insights' }),
    ).toBeVisible()
    await expect(page.getByText('strict_v1_logistic_top10_v1')).toBeVisible()
    await expect(page.getByText('2.500000×', { exact: false })).toBeVisible()
    await expect(page.getByText('Production Readiness: NO-GO')).toBeVisible()
    await expect(page.getByText('Generalization: NO-GO')).toBeVisible()
    await expect(page.getByText('Historical experimental evidence only')).toBeVisible()
    if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/dark/)
    else await expect(page.locator('html')).not.toHaveClass(/dark/)
    await expectNoOverflow(page)
    await page.screenshot({
      path: join(screenshots, `ml-${width}-${theme}.png`),
      fullPage: true,
    })

    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused()
    await page.keyboard.press('Enter')
    const refresh = page.getByRole('button', { name: 'Refresh Historical overview' })
    for (
      let i = 0;
      i < 16 && !(await refresh.evaluate((node) => node === document.activeElement));
      i += 1
    ) {
      await page.keyboard.press('Tab')
    }
    await expect(refresh).toBeFocused()
    expect(await refresh.evaluate((node) => node.matches(':focus-visible'))).toBe(true)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

    if (width === 360) {
      await page.locator('html').evaluate((root) => {
        root.style.fontSize = '200%'
      })
      await expectNoOverflow(page)
      await expect(page.getByText('Production Readiness: NO-GO')).toBeVisible()
      await page.screenshot({
        path: join(screenshots, 'ml-360-text-200.png'),
        fullPage: true,
      })
    }
    expect([...requests].sort()).toEqual([
      'GET /api/v1/ml/evaluation/summary',
      'GET /api/v1/ml/metadata',
    ])
  })
}
