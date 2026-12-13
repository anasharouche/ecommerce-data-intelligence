import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { normalizeMonthRange } from '@/lib/format'

interface MonthRangeValue {
  start: string
  end: string
}

export interface AppliedMonthRange {
  start_date?: string
  end_date?: string
}

interface MonthRangeFilterProps {
  value: MonthRangeValue
  onApply: (value: AppliedMonthRange) => void
  onReset: () => void
  min?: string | undefined
  max?: string | undefined
}

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

function normalizeOptionalRange(
  start: string,
  end: string,
  min?: string,
  max?: string,
): AppliedMonthRange {
  if (start && !MONTH_PATTERN.test(start)) throw new Error('Enter a valid start month.')
  if (end && !MONTH_PATTERN.test(end)) throw new Error('Enter a valid end month.')
  if (min && ((start && start < min) || (end && end < min))) {
    throw new Error(`Month bounds must be ${min} or later.`)
  }
  if (max && ((start && start > max) || (end && end > max))) {
    throw new Error(`Month bounds must be ${max} or earlier.`)
  }
  if (start && end) return normalizeMonthRange(start, end)
  return {
    ...(start ? { start_date: `${start}-01` } : {}),
    ...(end ? { end_date: `${end}-01` } : {}),
  }
}

export function MonthRangeFilter({
  value,
  onApply,
  onReset,
  min,
  max,
}: MonthRangeFilterProps) {
  return (
    <MonthRangeForm
      key={`${value.start}:${value.end}`}
      initialValue={value}
      onApply={onApply}
      onReset={onReset}
      min={min}
      max={max}
    />
  )
}

interface MonthRangeFormProps extends Omit<MonthRangeFilterProps, 'value'> {
  initialValue: MonthRangeValue
}

function MonthRangeForm({
  initialValue,
  onApply,
  onReset,
  min,
  max,
}: MonthRangeFormProps) {
  const [draft, setDraft] = useState(initialValue)
  const [error, setError] = useState<string | null>(null)

  const apply = () => {
    try {
      const normalized = normalizeOptionalRange(draft.start, draft.end, min, max)
      setError(null)
      onApply(normalized)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Invalid month range.')
    }
  }

  const reset = () => {
    setDraft({ start: '', end: '' })
    setError(null)
    onReset()
  }

  return (
    <fieldset className="rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">Month range</legend>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs font-medium">
          Start month
          <input
            className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
            type="month"
            min={min}
            max={max}
            value={draft.start}
            onChange={(event) =>
              setDraft((current) => ({ ...current, start: event.target.value }))
            }
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          End month
          <input
            className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
            type="month"
            min={min}
            max={max}
            value={draft.end}
            onChange={(event) =>
              setDraft((current) => ({ ...current, end: event.target.value }))
            }
          />
        </label>
        <Button type="button" onClick={apply}>
          Apply
        </Button>
        <Button type="button" variant="outline" onClick={reset}>
          Reset
        </Button>
      </div>
      {error ? (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}
