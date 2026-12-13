import Decimal from 'decimal.js'

const unavailable = 'Not available'
const decimal = (value: string | number) => new Decimal(value)
const cleanZero = (value: Decimal) => (value.isZero() ? new Decimal(0) : value)

export function formatBrl(value: string | null, fractionDigits = 2): string {
  if (value === null) return unavailable
  const fixed = cleanZero(decimal(value))
    .toDecimalPlaces(fractionDigits, Decimal.ROUND_HALF_UP)
    .toFixed(fractionDigits)
  const [whole, fraction] = fixed.split('.')
  const grouped = (whole ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `R$ ${fractionDigits ? `${grouped}.${fraction}` : grouped}`
}

export function formatAnalyticsPercentage(value: string | null, digits = 2): string {
  if (value === null) return unavailable
  return `${cleanZero(decimal(value)).toFixed(digits)}%`
}

export function formatMlRatio(value: number | null, digits = 2): string {
  if (value === null) return unavailable
  return `${cleanZero(decimal(value).times(100)).toFixed(digits)}%`
}

export function formatMetric(value: string | number | null, digits = 2): string {
  if (value === null) return unavailable
  return cleanZero(decimal(value)).toFixed(digits)
}

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/
export function formatMonthLabel(value: string): string {
  if (!MONTH_PATTERN.test(value)) throw new Error('Expected YYYY-MM')
  const [year, month] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, 1)))
}

export function normalizeMonthRange(
  start: string,
  end: string,
): { start_date: string; end_date: string } {
  if (!MONTH_PATTERN.test(start) || !MONTH_PATTERN.test(end))
    throw new Error('Expected YYYY-MM month bounds')
  if (start > end) throw new Error('Start month must not be after end month')
  return { start_date: `${start}-01`, end_date: `${end}-01` }
}
