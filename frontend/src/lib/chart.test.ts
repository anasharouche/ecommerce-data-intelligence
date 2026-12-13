import { describe, expect, it } from 'vitest'

import { escapeChartText, toChartNumber } from '@/lib/chart'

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
})
