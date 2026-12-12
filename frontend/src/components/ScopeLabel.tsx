import { Badge } from '@/components/ui/badge'

interface ScopeLabelProps {
  children: string
}

export function ScopeLabel({ children }: ScopeLabelProps) {
  return (
    <Badge variant="secondary" className="w-fit gap-2 px-3 py-1 text-xs font-semibold">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
      {children}
    </Badge>
  )
}
