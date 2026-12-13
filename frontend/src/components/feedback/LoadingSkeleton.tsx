import { cn } from 'cn'

interface LoadingSkeletonProps {
  label?: string
  lines?: number
  className?: string
}

export function LoadingSkeleton({
  label = 'Loading data',
  lines = 3,
  className,
}: LoadingSkeletonProps) {
  return (
    <div className={cn('space-y-3', className)} role="status" aria-label={label}>
      {Array.from({ length: Math.max(1, lines) }, (_, index) => (
        <div
          aria-hidden="true"
          className="h-4 animate-pulse rounded bg-muted motion-reduce:animate-none"
          key={index}
          style={{ width: index === lines - 1 ? '68%' : '100%' }}
        />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  )
}
