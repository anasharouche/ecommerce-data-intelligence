interface RequestIdDetailsProps {
  requestId?: string | undefined
}

export function RequestIdDetails({ requestId }: RequestIdDetailsProps) {
  if (!requestId) return null
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">Technical details</summary>
      <p className="mt-1 font-mono break-all">Request ID: {requestId}</p>
    </details>
  )
}
