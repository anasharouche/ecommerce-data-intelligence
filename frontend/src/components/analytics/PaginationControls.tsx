import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'

interface PaginationControlsProps {
  offset: number
  limit: number
  returnedRowCount: number
  onPrevious: () => void
  onNext: () => void
  nextDisabled?: boolean
}

export function PaginationControls({
  offset,
  limit,
  returnedRowCount,
  onPrevious,
  onNext,
  nextDisabled = false,
}: PaginationControlsProps) {
  const first = returnedRowCount > 0 ? offset + 1 : 0
  const last = offset + returnedRowCount
  const nextEnabled = returnedRowCount === limit && limit > 0

  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3"
      aria-label="Table pagination"
    >
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {returnedRowCount > 0
          ? `Loaded rows ${first.toLocaleString('en-US')}–${last.toLocaleString('en-US')}`
          : 'No rows loaded'}
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onPrevious}
          disabled={offset === 0}
        >
          <ChevronLeft aria-hidden="true" />
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onNext}
          disabled={!nextEnabled || nextDisabled}
        >
          Next
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  )
}
