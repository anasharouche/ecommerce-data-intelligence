import { Inbox } from 'lucide-react'

interface EmptyStateProps {
  title?: string
  description?: string
}

export function EmptyState({
  title = 'No data available',
  description = 'No rows match the current scope.',
}: EmptyStateProps) {
  return (
    <div className="grid min-h-40 place-items-center rounded-lg border border-dashed p-6 text-center">
      <div className="space-y-2">
        <Inbox aria-hidden="true" className="mx-auto size-6 text-muted-foreground" />
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  )
}
