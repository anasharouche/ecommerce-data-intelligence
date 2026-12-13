import { Badge } from '@/components/ui/badge'

interface ScopeLabelProps {
  children: string
}

export function ScopeLabel({ children }: ScopeLabelProps) {
  return (
    <Badge
      variant="secondary"
      className="h-auto w-fit max-w-full gap-2 overflow-visible px-3 py-1 text-xs font-semibold whitespace-normal"
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
      {children}
    </Badge>
  )
}
