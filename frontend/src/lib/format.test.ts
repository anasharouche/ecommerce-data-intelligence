import { describe, expect, it } from 'vitest'

import {
  formatAnalyticsPercentage,
  formatBrl,
  formatMetric,
  formatMlRatio,
  formatMonthLabel,
  normalizeMonthRange,
} from '@/lib/format'

describe('data formatting', () => {
  it('formats exact BRL strings with half-up display rounding', () => {
    expect(formatBrl('15843553.235')).toBe('R$ 15,843,553.24')
    expect(formatBrl('999999999999999999.994')).toBe('R$ 999,999,999,999,999,999.99')
  })

  it('distinguishes Analytics percentages, ML ratios, metrics, null, zero, and negatives', () => {
    expect(formatAnalyticsPercentage('6.77')).toBe('6.77%')
    expect(formatMlRatio(0.7707)).toBe('77.07%')
    expect(formatMetric(2.5)).toBe('2.50')
    expect(formatAnalyticsPercentage(null)).toBe('Not available')
    expect(formatAnalyticsPercentage('0')).toBe('0.00%')
    expect(formatAnalyticsPercentage('-0')).toBe('0.00%')
    expect(formatMetric(-2.5)).toBe('-2.50')
  })

  it('normalizes valid month ranges and formats labels without timezone drift', () => {
    expect(normalizeMonthRange('2018-05', '2018-08')).toEqual({
      start_date: '2018-05-01',
      end_date: '2018-08-01',
    })
    expect(formatMonthLabel('2018-05')).toBe('May 2018')
    expect(() => normalizeMonthRange('2018-08', '2018-05')).toThrow()
    expect(() => formatMonthLabel('2018-13')).toThrow()
  })
})
