import type {
  CategoryQuery,
  CategorySalesResponse,
  CustomerSatisfactionResponse,
  DeliveryPerformanceResponse,
  DeliverySatisfactionResponse,
  MonthlyQuery,
  MonthlySalesResponse,
  OverviewResponse,
  SellerPerformanceResponse,
  SellerQuery,
} from '@/api/contracts/types'
import { buildQuery, requestJson, type ApiResult } from '@/api/client/http'
import {
  categorySalesResponseSchema,
  customerSatisfactionResponseSchema,
  deliveryPerformanceResponseSchema,
  deliverySatisfactionResponseSchema,
  monthlySalesResponseSchema,
  overviewResponseSchema,
  sellerPerformanceResponseSchema,
} from '@/api/schemas'
import {
  categoryQuerySchema,
  monthlyQuerySchema,
  sellerQuerySchema,
  validateQuery,
} from '@/api/schemas/parameters'

const TIMEOUT = 15_000
const signalOptions = (signal?: AbortSignal) => (signal ? { signal } : {})

export const getOverview = (
  signal?: AbortSignal,
): Promise<ApiResult<OverviewResponse>> =>
  requestJson({
    path: '/api/v1/analytics/overview',
    schema: overviewResponseSchema,
    timeoutMs: TIMEOUT,
    ...signalOptions(signal),
  })

export const getMonthlySales = (
  params: MonthlyQuery = {},
  signal?: AbortSignal,
): Promise<ApiResult<MonthlySalesResponse>> => {
  const query = validateQuery(monthlyQuerySchema, params)
  return requestJson({
    path: '/api/v1/analytics/sales/monthly',
    schema: monthlySalesResponseSchema,
    timeoutMs: TIMEOUT,
    query: buildQuery({ start_date: query.start_date, end_date: query.end_date }),
    ...signalOptions(signal),
  })
}

export const getCategories = (
  params: CategoryQuery = {},
  signal?: AbortSignal,
): Promise<ApiResult<CategorySalesResponse>> => {
  const query = validateQuery(categoryQuerySchema, params)
  return requestJson({
    path: '/api/v1/analytics/categories',
    schema: categorySalesResponseSchema,
    timeoutMs: TIMEOUT,
    query: buildQuery({
      limit: query.limit,
      offset: query.offset,
      sort_by: query.sort_by,
      sort_order: query.sort_order,
    }),
    ...signalOptions(signal),
  })
}

export const getSellers = (
  params: SellerQuery = {},
  signal?: AbortSignal,
): Promise<ApiResult<SellerPerformanceResponse>> => {
  const query = validateQuery(sellerQuerySchema, params)
  return requestJson({
    path: '/api/v1/analytics/sellers',
    schema: sellerPerformanceResponseSchema,
    timeoutMs: TIMEOUT,
    query: buildQuery({
      limit: query.limit,
      offset: query.offset,
      sort_by: query.sort_by,
      sort_order: query.sort_order,
    }),
    ...signalOptions(signal),
  })
}

export const getMonthlyDelivery = (
  params: MonthlyQuery = {},
  signal?: AbortSignal,
): Promise<ApiResult<DeliveryPerformanceResponse>> => {
  const query = validateQuery(monthlyQuerySchema, params)
  return requestJson({
    path: '/api/v1/analytics/delivery/monthly',
    schema: deliveryPerformanceResponseSchema,
    timeoutMs: TIMEOUT,
    query: buildQuery({ start_date: query.start_date, end_date: query.end_date }),
    ...signalOptions(signal),
  })
}

export const getMonthlyReviews = (
  params: MonthlyQuery = {},
  signal?: AbortSignal,
): Promise<ApiResult<CustomerSatisfactionResponse>> => {
  const query = validateQuery(monthlyQuerySchema, params)
  return requestJson({
    path: '/api/v1/analytics/reviews/monthly',
    schema: customerSatisfactionResponseSchema,
    timeoutMs: TIMEOUT,
    query: buildQuery({ start_date: query.start_date, end_date: query.end_date }),
    ...signalOptions(signal),
  })
}

export const getDeliverySatisfaction = (
  signal?: AbortSignal,
): Promise<ApiResult<DeliverySatisfactionResponse>> =>
  requestJson({
    path: '/api/v1/analytics/delivery-satisfaction',
    schema: deliverySatisfactionResponseSchema,
    timeoutMs: TIMEOUT,
    ...signalOptions(signal),
  })
