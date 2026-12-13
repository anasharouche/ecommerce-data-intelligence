const LOCAL_API_BASE_URL = 'http://127.0.0.1:8000'

export function resolveApiBaseUrl(value = import.meta.env.VITE_API_BASE_URL): string {
  const candidate = value?.trim() || LOCAL_API_BASE_URL
  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    throw new Error('VITE_API_BASE_URL must be a valid absolute URL')
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('VITE_API_BASE_URL must use HTTP or HTTPS')
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error(
      'VITE_API_BASE_URL must not contain credentials, query, or fragment',
    )
  }
  if (parsed.pathname !== '/' && parsed.pathname !== '') {
    throw new Error('VITE_API_BASE_URL must not contain a base path')
  }
  return parsed.origin
}

export const API_BASE_URL = resolveApiBaseUrl()
