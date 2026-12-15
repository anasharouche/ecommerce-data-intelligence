import Decimal from 'decimal.js'

import type { MLMonthlyEvaluationResponse } from '@/api/contracts/types'

export type MonthlyEvaluation = MLMonthlyEvaluationResponse['data'][number]

export function displayMonthlyValue(
  value: number | null | undefined,
  unit: 'count' | 'score' | 'percent' | 'lift',
): string {
  if (value == null) return 'Not available'
  if (unit === 'count') return value.toLocaleString('en-US')
  const exact = new Decimal(value)
  if (unit === 'percent') return `${exact.times(100).toFixed()}%`
  return `${exact.toFixed()}${unit === 'lift' ? '×' : ''}`
}
