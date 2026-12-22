import { describe, expect, it } from 'vitest'

import {
  abbreviateChartIdentifier,
  escapeChartText,
  formatCompactAxisValue,
  toChartNumber,
} from '@/lib/chart'

describe('chart projections', () => {
  it('projects finite exact decimals while normalizing negative zero', () => {
    expect(toChartNumber('15843553.24')).toBe(15843553.24)
    expect(toChartNumber('-0')).toBe(0)
    expect(toChartNumber(-12.5)).toBe(-12.5)
  })

  it('rejects unsafe and non-finite chart values', () => {
    expect(() => toChartNumber('9007199254740992')).toThrow(/supported finite range/)
    expect(() => toChartNumber('Infinity')).toThrow(/supported finite range/)
  })

  it('escapes untrusted chart text', () => {
    expect(escapeChartText('<img src=x onerror="alert(1)">&')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;',
    )
  })

  it('compacts dense mobile axis values without changing source data', () => {
    expect(formatCompactAxisValue(0)).toBe('0')
    expect(formatCompactAxisValue(12_500)).toBe('12.5k')
    expect(formatCompactAxisValue(1_200_000)).toBe('1.2M')
    expect(formatCompactAxisValue(-249_640.7)).toBe('-249.6k')
  })

  it('abbreviates only the visual form of long chart identifiers', () => {
    const sellerId = '4869f7a5dfa277a7dca6462dcf3b52b2'
    expect(abbreviateChartIdentifier(sellerId)).toBe('4869f7…52b2')
    expect(abbreviateChartIdentifier('seller_7')).toBe('seller_7')
    expect(sellerId).toHaveLength(32)
  })
})
