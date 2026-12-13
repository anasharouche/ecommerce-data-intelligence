import type {
  LivenessResponse,
  ReadinessResponse,
  ReadinessUnavailableResponse,
} from '@/api/contracts/types'
import { requestJson, type ApiResult } from '@/api/client/http'
import {
  livenessResponseSchema,
  readinessResponseSchema,
  readinessUnavailableResponseSchema,
} from '@/api/schemas'
import { z } from 'zod'

const TIMEOUT = 5_000
const readinessSchema = z.union([
  readinessResponseSchema,
  readinessUnavailableResponseSchema,
])
const options = (signal?: AbortSignal) => (signal ? { signal } : {})

export const getLiveness = (
  signal?: AbortSignal,
): Promise<ApiResult<LivenessResponse>> =>
  requestJson({
    path: '/api/v1/health/live',
    schema: livenessResponseSchema,
    timeoutMs: TIMEOUT,
    ...options(signal),
  })
export const getReadiness = (
  signal?: AbortSignal,
): Promise<ApiResult<ReadinessResponse | ReadinessUnavailableResponse>> =>
  requestJson({
    path: '/api/v1/health/ready',
    schema: readinessSchema,
    timeoutMs: TIMEOUT,
    acceptedErrorStatus: 503,
    ...options(signal),
  })
