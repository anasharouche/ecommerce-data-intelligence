export type SortDirection = 'asc' | 'desc'

export interface SortOption {
  id: string
  label: string
}

interface SortControlProps {
  options: readonly SortOption[]
  sortBy: string
  direction: SortDirection
  onChange: (sortBy: string, direction: SortDirection) => void
}

const selectClassName =
  'h-8 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

export function SortControl({
  options,
  sortBy,
  direction,
  onChange,
}: SortControlProps) {
  return (
    <fieldset className="flex flex-wrap items-end gap-3">
      <legend className="sr-only">Sort loaded rows</legend>
      <label className="grid gap-1 text-xs font-medium">
        Sort by
        <select
          className={selectClassName}
          value={sortBy}
          onChange={(event) => onChange(event.target.value, direction)}
        >
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-medium">
        Direction
        <select
          className={selectClassName}
          value={direction}
          onChange={(event) => onChange(sortBy, event.target.value as SortDirection)}
        >
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
      </label>
    </fieldset>
  )
}
