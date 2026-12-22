import Decimal from 'decimal.js'

const MAX_SAFE = new Decimal(Number.MAX_SAFE_INTEGER)

/**
 * Projects an exact API decimal into the finite IEEE-754 range required by ECharts.
 * The original string must remain the source used for labels, tooltips and tables.
 */
export function toChartNumber(value: string | number): number {
  const exact = new Decimal(value)
  if (!exact.isFinite() || exact.abs().greaterThan(MAX_SAFE)) {
    throw new Error('Chart value is outside the supported finite range')
  }

  const projected = exact.toNumber()
  if (!Number.isFinite(projected)) {
    throw new Error('Chart value could not be projected safely')
  }
  return Object.is(projected, -0) ? 0 : projected
}

export function escapeChartText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function formatCompactAxisValue(value: number): string {
  const absolute = Math.abs(value)
  if (absolute >= 1_000_000) {
    return `${new Decimal(value).dividedBy(1_000_000).toDecimalPlaces(1)}M`
  }
  if (absolute >= 1_000) {
    return `${new Decimal(value).dividedBy(1_000).toDecimalPlaces(1)}k`
  }
  return new Decimal(value).toDecimalPlaces(1).toString()
}

export function abbreviateChartIdentifier(value: string): string {
  return value.length <= 12 ? value : `${value.slice(0, 6)}…${value.slice(-4)}`
}
