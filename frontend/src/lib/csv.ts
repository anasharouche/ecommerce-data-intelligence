import Decimal from 'decimal.js'

export type CsvValueKind = 'decimal' | 'number' | 'text'

export interface CsvColumn<Row> {
  header: string
  value: (row: Row) => string | number | null | undefined
  kind?: CsvValueKind
}

const STRICT_DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/

function hasFormulaPrefix(value: string): boolean {
  let position = 0
  while (position < value.length && (value.charCodeAt(position) || 0) <= 32)
    position += 1
  return '=+-@'.includes(value[position] ?? '')
}

function isValidatedNumeric(value: string | number): boolean {
  if (typeof value === 'number') return Number.isFinite(value)
  if (!STRICT_DECIMAL.test(value)) return false
  try {
    return new Decimal(value).isFinite()
  } catch {
    return false
  }
}

export function protectCsvCell(
  value: string | number | null | undefined,
  kind: CsvValueKind = 'text',
): string {
  if (value === null || value === undefined) return ''
  const text = String(value)
  if (kind !== 'text' && isValidatedNumeric(value)) return text
  return hasFormulaPrefix(text) ? `'${text}` : text
}

export function quoteCsvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

export function createCsv<Row>(
  rows: readonly Row[],
  columns: readonly CsvColumn<Row>[],
) {
  const lines = [
    columns.map((column) => quoteCsvCell(protectCsvCell(column.header))).join(','),
    ...rows.map((row) =>
      columns
        .map((column) =>
          quoteCsvCell(protectCsvCell(column.value(row), column.kind ?? 'text')),
        )
        .join(','),
    ),
  ]
  return `${lines.join('\r\n')}\r\n`
}

export function safeCsvFilename(filename: string): string {
  const basename = filename.replace(/\.csv$/i, '').replace(/[^a-zA-Z0-9._-]+/g, '-')
  return `${basename.replace(/^[.-]+|[.-]+$/g, '') || 'export'}.csv`
}

export function downloadCsv<Row>(
  filename: string,
  rows: readonly Row[],
  columns: readonly CsvColumn<Row>[],
) {
  const url = URL.createObjectURL(
    new Blob([createCsv(rows, columns)], { type: 'text/csv;charset=utf-8' }),
  )
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = safeCsvFilename(filename)
  anchor.click()
  URL.revokeObjectURL(url)
}
