import type { operations } from '@/api/generated/openapi'

export type OverviewResponse =
  operations['overview_api_v1_analytics_overview_get']['responses'][200]['content']['application/json']
export type MonthlySalesResponse =
  operations['monthly_sales_api_v1_analytics_sales_monthly_get']['responses'][200]['content']['application/json']
export type CategorySalesResponse =
  operations['categories_api_v1_analytics_categories_get']['responses'][200]['content']['application/json']
export type SellerPerformanceResponse =
  operations['sellers_api_v1_analytics_sellers_get']['responses'][200]['content']['application/json']
export type DeliveryPerformanceResponse =
  operations['monthly_delivery_api_v1_analytics_delivery_monthly_get']['responses'][200]['content']['application/json']
export type CustomerSatisfactionResponse =
  operations['monthly_reviews_api_v1_analytics_reviews_monthly_get']['responses'][200]['content']['application/json']
export type DeliverySatisfactionResponse =
  operations['delivery_satisfaction_api_v1_analytics_delivery_satisfaction_get']['responses'][200]['content']['application/json']

export type LivenessResponse =
  operations['liveness_api_v1_health_live_get']['responses'][200]['content']['application/json']
export type ReadinessResponse =
  operations['readiness_api_v1_health_ready_get']['responses'][200]['content']['application/json']
export type ReadinessUnavailableResponse =
  operations['readiness_api_v1_health_ready_get']['responses'][503]['content']['application/json']

export type MLMetadataResponse =
  operations['metadata_api_v1_ml_metadata_get']['responses'][200]['content']['application/json']
export type MLEvaluationSummaryResponse =
  operations['evaluation_summary_api_v1_ml_evaluation_summary_get']['responses'][200]['content']['application/json']
export type MLMonthlyEvaluationResponse =
  operations['monthly_evaluation_api_v1_ml_evaluation_monthly_get']['responses'][200]['content']['application/json']
export type MLLimitationsResponse =
  operations['limitations_api_v1_ml_limitations_get']['responses'][200]['content']['application/json']
export type AnalyticsValidationErrorResponse =
  operations['monthly_sales_api_v1_analytics_sales_monthly_get']['responses'][422]['content']['application/json']
export type AnalyticsUnavailableResponse =
  operations['overview_api_v1_analytics_overview_get']['responses'][503]['content']['application/json']
export type NormalizedErrorResponse =
  operations['metadata_api_v1_ml_metadata_get']['responses'][503]['content']['application/json']

export type CategoryQuery =
  operations['categories_api_v1_analytics_categories_get']['parameters']['query']
export type SellerQuery =
  operations['sellers_api_v1_analytics_sellers_get']['parameters']['query']
export type MonthlyQuery =
  operations['monthly_sales_api_v1_analytics_sales_monthly_get']['parameters']['query']
