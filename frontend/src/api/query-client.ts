import { QueryClient } from '@tanstack/react-query'

import { isApiClientError } from '@/api/client/errors'

export function shouldRetryAnalytics(failureCount: number, error: unknown): boolean {
  return (
    failureCount < 1 &&
    isApiClientError(error) &&
    error.retryable &&
    error.kind !== 'cancelled'
  )
}

export function shouldRetryMl(failureCount: number, error: unknown): boolean {
  return (
    failureCount < 1 &&
    isApiClientError(error) &&
    error.retryable &&
    (error.kind !== 'http' || error.status === 503)
  )
}

export const retryDelay = (attempt: number) => Math.min(500 * 2 ** attempt, 2_000)

export function createApiQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 0,
        gcTime: 60_000,
        retry: false,
        retryDelay,
        refetchOnMount: true,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        refetchInterval: false,
      },
      mutations: { retry: false },
    },
  })
}
