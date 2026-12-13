import { queryOptions } from '@tanstack/react-query'

import type { CategoryQuery, MonthlyQuery, SellerQuery } from '@/api/contracts/types'
import {
  getCategories,
  getDeliverySatisfaction,
  getLiveness,
  getMlEvaluationSummary,
  getMlLimitations,
  getMlMetadata,
  getMlMonthlyEvaluation,
  getMonthlyDelivery,
  getMonthlyReviews,
  getMonthlySales,
  getOverview,
  getReadiness,
  getSellers,
} from '@/api/endpoints'
import { apiKeys } from '@/api/query-keys'
import { retryDelay, shouldRetryAnalytics, shouldRetryMl } from '@/api/query-client'

const analyticsPolicy = {
  staleTime: 60_000,
  gcTime: 900_000,
  retry: shouldRetryAnalytics,
  retryDelay,
  refetchOnWindowFocus: false,
  refetchOnReconnect: true,
  refetchOnMount: true,
} as const
const mlPolicy = {
  staleTime: 86_400_000,
  gcTime: 86_400_000,
  retry: shouldRetryMl,
  retryDelay,
  refetchOnWindowFocus: false,
  refetchOnReconnect: true,
  refetchOnMount: true,
} as const
interface HealthQueryPolicy {
  enabled?: boolean
  polling?: boolean
}

const healthPolicy = ({ enabled = true, polling = false }: HealthQueryPolicy = {}) =>
  ({
    enabled,
    staleTime: 0,
    gcTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    refetchOnMount: true,
    refetchInterval: polling ? 30_000 : false,
    refetchIntervalInBackground: false,
  }) as const

export const overviewQueryOptions = () =>
  queryOptions({
    queryKey: apiKeys.analytics.overview(),
    queryFn: ({ signal }) => getOverview(signal),
    ...analyticsPolicy,
  })
export const monthlySalesQueryOptions = (params: MonthlyQuery = {}) =>
  queryOptions({
    queryKey: apiKeys.analytics.monthlySales(params),
    queryFn: ({ signal }) => getMonthlySales(params, signal),
    ...analyticsPolicy,
  })
export const categoriesQueryOptions = (params: CategoryQuery = {}) =>
  queryOptions({
    queryKey: apiKeys.analytics.categories(params),
    queryFn: ({ signal }) => getCategories(params, signal),
    ...analyticsPolicy,
  })
export const sellersQueryOptions = (params: SellerQuery = {}) =>
  queryOptions({
    queryKey: apiKeys.analytics.sellers(params),
    queryFn: ({ signal }) => getSellers(params, signal),
    ...analyticsPolicy,
  })
export const monthlyDeliveryQueryOptions = (params: MonthlyQuery = {}) =>
  queryOptions({
    queryKey: apiKeys.analytics.monthlyDelivery(params),
    queryFn: ({ signal }) => getMonthlyDelivery(params, signal),
    ...analyticsPolicy,
  })
export const monthlyReviewsQueryOptions = (params: MonthlyQuery = {}) =>
  queryOptions({
    queryKey: apiKeys.analytics.monthlyReviews(params),
    queryFn: ({ signal }) => getMonthlyReviews(params, signal),
    ...analyticsPolicy,
  })
export const deliverySatisfactionQueryOptions = () =>
  queryOptions({
    queryKey: apiKeys.analytics.deliverySatisfaction(),
    queryFn: ({ signal }) => getDeliverySatisfaction(signal),
    ...analyticsPolicy,
  })
export const mlMetadataQueryOptions = () =>
  queryOptions({
    queryKey: apiKeys.ml.metadata(),
    queryFn: ({ signal }) => getMlMetadata(signal),
    ...mlPolicy,
  })
export const mlSummaryQueryOptions = () =>
  queryOptions({
    queryKey: apiKeys.ml.summary(),
    queryFn: ({ signal }) => getMlEvaluationSummary(signal),
    ...mlPolicy,
  })
export const mlMonthlyQueryOptions = () =>
  queryOptions({
    queryKey: apiKeys.ml.monthly(),
    queryFn: ({ signal }) => getMlMonthlyEvaluation(signal),
    ...mlPolicy,
  })
export const mlLimitationsQueryOptions = () =>
  queryOptions({
    queryKey: apiKeys.ml.limitations(),
    queryFn: ({ signal }) => getMlLimitations(signal),
    ...mlPolicy,
  })
export const livenessQueryOptions = (policy: HealthQueryPolicy = {}) =>
  queryOptions({
    queryKey: apiKeys.health.live(),
    queryFn: ({ signal }) => getLiveness(signal),
    ...healthPolicy(policy),
  })
export const readinessQueryOptions = (policy: HealthQueryPolicy = {}) =>
  queryOptions({
    queryKey: apiKeys.health.ready(),
    queryFn: ({ signal }) => getReadiness(signal),
    ...healthPolicy(policy),
  })
