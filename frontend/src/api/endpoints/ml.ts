import type {
  MLEvaluationSummaryResponse,
  MLLimitationsResponse,
  MLMetadataResponse,
  MLMonthlyEvaluationResponse,
} from '@/api/contracts/types'
import { requestJson, type ApiResult } from '@/api/client/http'
import {
  mlEvaluationSummaryResponseSchema,
  mlLimitationsResponseSchema,
  mlMetadataResponseSchema,
  mlMonthlyEvaluationResponseSchema,
} from '@/api/schemas'

const TIMEOUT = 10_000
const options = (signal?: AbortSignal) => (signal ? { signal } : {})

export const getMlMetadata = (
  signal?: AbortSignal,
): Promise<ApiResult<MLMetadataResponse>> =>
  requestJson({
    path: '/api/v1/ml/metadata',
    schema: mlMetadataResponseSchema,
    timeoutMs: TIMEOUT,
    ...options(signal),
  })
export const getMlEvaluationSummary = (
  signal?: AbortSignal,
): Promise<ApiResult<MLEvaluationSummaryResponse>> =>
  requestJson({
    path: '/api/v1/ml/evaluation/summary',
    schema: mlEvaluationSummaryResponseSchema,
    timeoutMs: TIMEOUT,
    ...options(signal),
  })
export const getMlMonthlyEvaluation = (
  signal?: AbortSignal,
): Promise<ApiResult<MLMonthlyEvaluationResponse>> =>
  requestJson({
    path: '/api/v1/ml/evaluation/monthly',
    schema: mlMonthlyEvaluationResponseSchema,
    timeoutMs: TIMEOUT,
    ...options(signal),
  })
export const getMlLimitations = (
  signal?: AbortSignal,
): Promise<ApiResult<MLLimitationsResponse>> =>
  requestJson({
    path: '/api/v1/ml/limitations',
    schema: mlLimitationsResponseSchema,
    timeoutMs: TIMEOUT,
    ...options(signal),
  })
