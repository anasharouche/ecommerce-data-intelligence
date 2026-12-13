import type { CategoryQuery, MonthlyQuery, SellerQuery } from '@/api/contracts/types'

const monthly = (params: MonthlyQuery = {}) => ({
  start_date: params.start_date ?? null,
  end_date: params.end_date ?? null,
})
const categories = (params: CategoryQuery = {}) => ({
  limit: params.limit ?? 20,
  offset: params.offset ?? 0,
  sort_by: params.sort_by ?? 'total_sales',
  sort_order: params.sort_order ?? 'desc',
})
const sellers = (params: SellerQuery = {}) => ({
  limit: params.limit ?? 20,
  offset: params.offset ?? 0,
  sort_by: params.sort_by ?? 'total_sales',
  sort_order: params.sort_order ?? 'desc',
})

export const apiKeys = {
  analytics: {
    overview: () => ['analytics', 'overview'] as const,
    monthlySales: (params?: MonthlyQuery) =>
      ['analytics', 'monthly-sales', monthly(params)] as const,
    categories: (params?: CategoryQuery) =>
      ['analytics', 'categories', categories(params)] as const,
    sellers: (params?: SellerQuery) =>
      ['analytics', 'sellers', sellers(params)] as const,
    monthlyDelivery: (params?: MonthlyQuery) =>
      ['analytics', 'monthly-delivery', monthly(params)] as const,
    monthlyReviews: (params?: MonthlyQuery) =>
      ['analytics', 'monthly-reviews', monthly(params)] as const,
    deliverySatisfaction: () => ['analytics', 'delivery-satisfaction'] as const,
  },
  ml: {
    metadata: () => ['ml', 'metadata'] as const,
    summary: () => ['ml', 'evaluation-summary'] as const,
    monthly: () => ['ml', 'evaluation-monthly'] as const,
    limitations: () => ['ml', 'limitations'] as const,
  },
  health: {
    live: () => ['health', 'live'] as const,
    ready: () => ['health', 'ready'] as const,
  },
}
