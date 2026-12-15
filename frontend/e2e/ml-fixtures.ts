import type { Page } from '@playwright/test'

import { mlFixtures } from '../src/test/api-fixtures'

export async function installMlFixtures(page: Page) {
  await page.route('http://127.0.0.1:8000/api/v1/ml/**', async (route) => {
    const { pathname, search } = new URL(route.request().url())
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'X-Request-ID': 'ml-synthetic',
    }
    if (route.request().method() !== 'GET' || search) {
      await route.abort('blockedbyclient')
      return
    }
    if (pathname === '/api/v1/ml/metadata') {
      await route.fulfill({ json: mlFixtures.metadata, headers })
    } else if (pathname === '/api/v1/ml/evaluation/summary') {
      await route.fulfill({ json: mlFixtures.summary, headers })
    } else if (pathname === '/api/v1/ml/evaluation/monthly') {
      await route.fulfill({ json: mlFixtures.monthly, headers })
    } else if (pathname === '/api/v1/ml/limitations') {
      await route.fulfill({ json: mlFixtures.limitations, headers })
    } else {
      await route.abort('blockedbyclient')
    }
  })
}
