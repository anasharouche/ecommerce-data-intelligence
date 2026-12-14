import type { z } from 'zod'

import { API_BASE_URL } from '@/api/client/config'
import { ApiClientError } from '@/api/client/errors'
import { normalizedErrorResponseSchema } from '@/api/schemas/errors'

export interface ApiTransportMeta {
  status: number
  requestId: string | undefined
}

export interface ApiResult<T> {
  data: T
  transport: ApiTransportMeta
}

interface RequestOptions<T> {
  path: `/${string}`
  schema: z.ZodType<T>
  timeoutMs: number
  signal?: AbortSignal
  query?: URLSearchParams
  acceptedErrorStatus?: number
}

function abortError(kind: 'cancelled' | 'timeout', cause?: unknown): ApiClientError {
  return new ApiClientError(
    kind === 'timeout' ? 'The API request timed out' : 'The API request was cancelled',
    { kind, retryable: kind === 'timeout', cause },
  )
}

export async function requestJson<T>(
  options: RequestOptions<T>,
): Promise<ApiResult<T>> {
  if (options.signal?.aborted) throw abortError('cancelled', options.signal.reason)

  const controller = new AbortController()
  let timedOut = false
  const cancel = () => controller.abort(options.signal?.reason)
  options.signal?.addEventListener('abort', cancel, { once: true })
  const timer = globalThis.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, options.timeoutMs)

  const url = new URL(options.path, API_BASE_URL)
  if (options.query) url.search = options.query.toString()

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      credentials: 'omit',
    })
    const headerRequestId = response.headers.get('x-request-id') ?? undefined
    const body = await response.text()
    let payload: unknown
    try {
      payload = JSON.parse(body) as unknown
    } catch (cause) {
      throw new ApiClientError('The API returned invalid JSON', {
        kind: 'invalid-response',
        status: response.status,
        headerRequestId,
        cause,
      })
    }

    if (!response.ok && response.status !== options.acceptedErrorStatus) {
      const normalized = normalizedErrorResponseSchema.safeParse(payload)
      if (normalized.success) {
        const bodyRequestId = normalized.data.error.request_id
        throw new ApiClientError(normalized.data.error.message, {
          kind: 'http',
          status: response.status,
          code: normalized.data.error.code,
          requestId: bodyRequestId,
          headerRequestId,
          retryable: response.status >= 500,
        })
      }
      throw new ApiClientError('The API request failed', {
        kind: 'http',
        status: response.status,
        headerRequestId,
        retryable: response.status >= 500,
      })
    }

    const parsed = options.schema.safeParse(payload)
    if (!parsed.success) {
      throw new ApiClientError('The API response violated its contract', {
        kind: 'contract',
        status: response.status,
        headerRequestId,
        cause: parsed.error,
      })
    }
    return {
      data: parsed.data,
      transport: { status: response.status, requestId: headerRequestId },
    }
  } catch (cause) {
    if (cause instanceof ApiClientError) throw cause
    if (timedOut) throw abortError('timeout', cause)
    if (options.signal?.aborted) throw abortError('cancelled', cause)
    if (controller.signal.aborted) throw abortError('cancelled', cause)
    throw new ApiClientError('The API could not be reached', {
      kind: 'network',
      retryable: true,
      cause,
    })
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', cancel)
  }
}

export function buildQuery(
  values: Record<string, string | number | null | undefined>,
): URLSearchParams {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null) query.set(key, String(value))
  }
  return query
}
