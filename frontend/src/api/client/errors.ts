export type ApiErrorKind =
  | 'parameter'
  | 'http'
  | 'network'
  | 'timeout'
  | 'cancelled'
  | 'invalid-response'
  | 'contract'

export class ApiClientError extends Error {
  public readonly kind: ApiErrorKind
  public readonly status: number | undefined
  public readonly code: string | undefined
  public readonly requestId: string | undefined
  public readonly headerRequestId: string | undefined
  public readonly retryable: boolean

  public constructor(
    message: string,
    options: {
      kind: ApiErrorKind
      status?: number | undefined
      code?: string | undefined
      requestId?: string | undefined
      headerRequestId?: string | undefined
      retryable?: boolean
      cause?: unknown
    },
  ) {
    super(message, { cause: options.cause })
    this.name = 'ApiClientError'
    this.kind = options.kind
    this.status = options.status
    this.code = options.code
    this.requestId = options.requestId
    this.headerRequestId = options.headerRequestId
    this.retryable = options.retryable ?? false
  }
}

export function isApiClientError(value: unknown): value is ApiClientError {
  return value instanceof ApiClientError
}
