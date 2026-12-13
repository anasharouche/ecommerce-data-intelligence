import type { Page, Route } from '@playwright/test'

const analyticsMeta = {
  scope: 'all_time',
  percentage_scale: '0-100',
  decimal_serialization: 'string',
}
const categories = Array.from({ length: 20 }, (_, index) => ({
  category_name: index === 0 ? '=formula-safe-export' : `category_${index}`,
  items_sold: 100 - index,
  total_orders: 90 - index,
  distinct_products: 80 - index,
  product_revenue: `${1000 - index}.123456789`,
  freight_revenue: `${100 - index}.000000001`,
  total_sales: `${1100 - index}.123456790`,
  avg_item_price: index === 19 ? null : `${10 + index}.123456789`,
  sales_share_pct: index === 19 ? null : `${20 - index}.1234`,
  sales_rank: index + 1,
}))
const overview = {
  data: {
    total_orders: 99441,
    delivered_orders: 96470,
    orders_with_items: 98666,
    total_sales: '15843553.240000001',
    total_product_revenue: '13591643.700000001',
    total_freight: '2251909.540000000',
    avg_order_value: '160.580000001',
    total_payments: '16008872.120000001',
    delayed_orders: 6535,
    delay_rate: '6.7700',
    avg_delivery_days: '12.5000',
    total_reviews: 99224,
    avg_review_score: '4.0860',
    satisfaction_rate: '77.0700',
  },
  meta: analyticsMeta,
}
const sales = {
  data: [
    {
      sales_month: '2018-01-01',
      total_orders: 100,
      delivered_orders: 95,
      orders_with_items: 98,
      product_revenue: '10000.123456789',
      freight_revenue: '1000.000000001',
      total_sales: '11000.123456790',
      avg_order_value: '112.246157722',
      sales_growth_pct: null,
    },
    {
      sales_month: '2018-02-01',
      total_orders: 120,
      delivered_orders: 116,
      orders_with_items: 119,
      product_revenue: '12000.000000009',
      freight_revenue: '1200.000000001',
      total_sales: '13200.000000010',
      avg_order_value: '110.924369748',
      sales_growth_pct: '19.998653122',
    },
  ],
  meta: {
    ...analyticsMeta,
    scope: 'filtered_period',
    start_date: null,
    end_date: null,
  },
}

async function fulfill(route: Route) {
  const url = new URL(route.request().url())
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'X-Request-ID': 'e2e-synthetic',
  }
  if (url.pathname.endsWith('/overview')) {
    await route.fulfill({ json: overview, headers })
    return
  }
  if (url.pathname.endsWith('/sales/monthly')) {
    await route.fulfill({
      json: {
        ...sales,
        meta: {
          ...sales.meta,
          start_date: url.searchParams.get('start_date'),
          end_date: url.searchParams.get('end_date'),
        },
      },
      headers,
    })
    return
  }
  if (url.pathname.endsWith('/categories')) {
    const limit = Number(url.searchParams.get('limit') ?? 20)
    const offset = Number(url.searchParams.get('offset') ?? 0)
    const sortBy = url.searchParams.get('sort_by') ?? 'total_sales'
    const sortOrder = url.searchParams.get('sort_order') ?? 'desc'
    await route.fulfill({
      json: {
        data: offset >= 20 ? [] : categories.slice(0, limit),
        meta: {
          ...analyticsMeta,
          limit,
          offset,
          sort_by: sortBy,
          sort_order: sortOrder,
        },
      },
      headers,
    })
    return
  }
  await route.abort('blockedbyclient')
}

export async function installAnalyticsFixtures(page: Page) {
  await page.route('http://127.0.0.1:8000/api/v1/analytics/**', fulfill)
}
