import type { z } from 'zod'

import type {
  AnalyticsUnavailableResponse,
  AnalyticsValidationErrorResponse,
  CategorySalesResponse,
  CustomerSatisfactionResponse,
  DeliveryPerformanceResponse,
  DeliverySatisfactionResponse,
  LivenessResponse,
  MLEvaluationSummaryResponse,
  MLLimitationsResponse,
  MLMetadataResponse,
  MLMonthlyEvaluationResponse,
  MonthlySalesResponse,
  NormalizedErrorResponse,
  OverviewResponse,
  ReadinessResponse,
  ReadinessUnavailableResponse,
  SellerPerformanceResponse,
} from '@/api/contracts/types'
import type { operations } from '@/api/generated/openapi'
import type {
  categorySalesResponseSchema,
  customerSatisfactionResponseSchema,
  deliveryPerformanceResponseSchema,
  deliverySatisfactionResponseSchema,
  monthlySalesResponseSchema,
  overviewResponseSchema,
  sellerPerformanceResponseSchema,
} from '@/api/schemas/analytics'
import type { normalizedErrorResponseSchema } from '@/api/schemas/errors'
import type {
  livenessResponseSchema,
  readinessResponseSchema,
  readinessUnavailableResponseSchema,
} from '@/api/schemas/health'
import type {
  mlEvaluationSummaryResponseSchema,
  mlLimitationsResponseSchema,
  mlMetadataResponseSchema,
  mlMonthlyEvaluationResponseSchema,
} from '@/api/schemas/ml'

type IsAssignable<Source, Target> = [Source] extends [Target] ? true : false
type Assert<Condition extends true> = Condition

type GeneratedAnalyticsErrorContracts = [
  operations['overview_api_v1_analytics_overview_get']['responses'][503]['content']['application/json'],
  operations['monthly_sales_api_v1_analytics_sales_monthly_get']['responses'][422]['content']['application/json'],
  operations['monthly_sales_api_v1_analytics_sales_monthly_get']['responses'][503]['content']['application/json'],
  operations['categories_api_v1_analytics_categories_get']['responses'][422]['content']['application/json'],
  operations['categories_api_v1_analytics_categories_get']['responses'][503]['content']['application/json'],
  operations['sellers_api_v1_analytics_sellers_get']['responses'][422]['content']['application/json'],
  operations['sellers_api_v1_analytics_sellers_get']['responses'][503]['content']['application/json'],
  operations['monthly_delivery_api_v1_analytics_delivery_monthly_get']['responses'][422]['content']['application/json'],
  operations['monthly_delivery_api_v1_analytics_delivery_monthly_get']['responses'][503]['content']['application/json'],
  operations['monthly_reviews_api_v1_analytics_reviews_monthly_get']['responses'][422]['content']['application/json'],
  operations['monthly_reviews_api_v1_analytics_reviews_monthly_get']['responses'][503]['content']['application/json'],
  operations['delivery_satisfaction_api_v1_analytics_delivery_satisfaction_get']['responses'][503]['content']['application/json'],
]

// Zod outputs must always satisfy generated OpenAPI response types. Some runtime
// schemas are intentionally narrower: governance literals, semantic ranges, and
// the liveness status that FastAPI emits despite its OpenAPI default.
export type ContractCompatibilityAssertions = [
  Assert<IsAssignable<z.output<typeof overviewResponseSchema>, OverviewResponse>>,
  Assert<
    IsAssignable<z.output<typeof monthlySalesResponseSchema>, MonthlySalesResponse>
  >,
  Assert<
    IsAssignable<z.output<typeof categorySalesResponseSchema>, CategorySalesResponse>
  >,
  Assert<
    IsAssignable<
      z.output<typeof sellerPerformanceResponseSchema>,
      SellerPerformanceResponse
    >
  >,
  Assert<
    IsAssignable<
      z.output<typeof deliveryPerformanceResponseSchema>,
      DeliveryPerformanceResponse
    >
  >,
  Assert<
    IsAssignable<
      z.output<typeof customerSatisfactionResponseSchema>,
      CustomerSatisfactionResponse
    >
  >,
  Assert<
    IsAssignable<
      z.output<typeof deliverySatisfactionResponseSchema>,
      DeliverySatisfactionResponse
    >
  >,
  Assert<IsAssignable<z.output<typeof livenessResponseSchema>, LivenessResponse>>,
  Assert<IsAssignable<z.output<typeof readinessResponseSchema>, ReadinessResponse>>,
  Assert<
    IsAssignable<
      z.output<typeof readinessUnavailableResponseSchema>,
      ReadinessUnavailableResponse
    >
  >,
  Assert<IsAssignable<z.output<typeof mlMetadataResponseSchema>, MLMetadataResponse>>,
  Assert<
    IsAssignable<
      z.output<typeof mlEvaluationSummaryResponseSchema>,
      MLEvaluationSummaryResponse
    >
  >,
  Assert<
    IsAssignable<
      z.output<typeof mlMonthlyEvaluationResponseSchema>,
      MLMonthlyEvaluationResponse
    >
  >,
  Assert<
    IsAssignable<z.output<typeof mlLimitationsResponseSchema>, MLLimitationsResponse>
  >,
  Assert<
    IsAssignable<
      z.output<typeof normalizedErrorResponseSchema>,
      NormalizedErrorResponse
    >
  >,
  Assert<
    IsAssignable<
      z.output<typeof normalizedErrorResponseSchema>,
      AnalyticsValidationErrorResponse
    >
  >,
  Assert<
    IsAssignable<
      z.output<typeof normalizedErrorResponseSchema>,
      AnalyticsUnavailableResponse
    >
  >,
  Assert<
    IsAssignable<GeneratedAnalyticsErrorContracts[number], NormalizedErrorResponse>
  >,
  Assert<
    IsAssignable<NormalizedErrorResponse, GeneratedAnalyticsErrorContracts[number]>
  >,
]
