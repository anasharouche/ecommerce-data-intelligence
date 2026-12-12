import { z } from 'zod'

const DECIMAL_PATTERN = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/
const ISO_DATE_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/
const YEAR_MONTH_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])$/

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 0))
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month &&
    parsed.getUTCDate() === day
  )
}

function isPercentageString(value: string): boolean {
  if (!DECIMAL_PATTERN.test(value) || value.startsWith('-')) return false
  const [integerPart, fractionPart = ''] = value.split('.')
  const integer = BigInt(integerPart ?? '0')
  return integer < 100n || (integer === 100n && /^0*$/.test(fractionPart))
}

export const nonEmptyStringSchema = z.string().min(1)
export const decimalStringSchema = z.string().regex(DECIMAL_PATTERN)
export const percentageStringSchema = decimalStringSchema.refine(isPercentageString, {
  message: 'Expected percentage points between 0 and 100',
})
export const isoDateSchema = z.string().refine(isValidIsoDate, {
  message: 'Expected a valid ISO YYYY-MM-DD date',
})
export const yearMonthSchema = z.string().regex(YEAR_MONTH_PATTERN)
export const nonNegativeIntegerSchema = z.number().int().nonnegative()
export const positiveIntegerSchema = z.number().int().positive()
export const finiteNumberSchema = z.number().finite()
export const ratioSchema = finiteNumberSchema.min(0).max(1)
export const nonNegativeMetricSchema = finiteNumberSchema.nonnegative()
