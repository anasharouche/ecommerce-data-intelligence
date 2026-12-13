import { describe, expect, it, vi } from 'vitest'

import {
  createCsv,
  downloadCsv,
  protectCsvCell,
  quoteCsvCell,
  safeCsvFilename,
} from '@/lib/csv'

describe('CSV export', () => {
  it('escapes RFC 4180 separators and preserves exact decimal strings', () => {
    const csv = createCsv(
      [
        { category: 'Home, "Office"', sales: '15843553.2400' },
        { category: 'Line\r\nbreak', sales: '-2.50' },
      ],
      [
        { header: 'Category', value: (row) => row.category },
        { header: 'Sales', value: (row) => row.sales, kind: 'decimal' },
      ],
    )
    expect(csv).toBe(
      'Category,Sales\r\n"Home, ""Office""",15843553.2400\r\n"Line\r\nbreak",-2.50\r\n',
    )
  })

  it('neutralizes spreadsheet formulas without changing validated numeric cells', () => {
    expect(protectCsvCell('=HYPERLINK("bad")')).toBe('\'=HYPERLINK("bad")')
    expect(protectCsvCell('  +SUM(1,1)')).toBe("'  +SUM(1,1)")
    expect(protectCsvCell('-12.50', 'decimal')).toBe('-12.50')
    expect(protectCsvCell('-not-a-number', 'decimal')).toBe("'-not-a-number")
    expect(protectCsvCell('\t@malicious seller')).toBe("'\t@malicious seller")
    expect(protectCsvCell('\r\n=1+1')).toBe("'\r\n=1+1")
    expect(protectCsvCell('Café São Paulo')).toBe('Café São Paulo')
    expect(protectCsvCell(null)).toBe('')
    expect(quoteCsvCell('safe')).toBe('safe')
  })

  it('sanitizes filenames and releases generated object URLs', () => {
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:test')
    const revokeObjectURL = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})

    downloadCsv(
      '../unsafe report.csv',
      [{ id: 1 }],
      [{ header: 'ID', value: (row) => row.id, kind: 'number' }],
    )

    expect(safeCsvFilename('../unsafe report.csv')).toBe('unsafe-report.csv')
    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test')
  })
})
