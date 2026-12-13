import { QueryClientProvider } from '@tanstack/react-query'
import { useState, type PropsWithChildren } from 'react'

import { createApiQueryClient } from '@/api/query-client'

export function ApiQueryProvider({ children }: PropsWithChildren) {
  const [client] = useState(createApiQueryClient)
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
