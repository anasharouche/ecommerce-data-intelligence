import { z } from 'zod'

import { ApiClientError } from '@/api/client/errors'
import { isoDateSchema } from '@/api/schemas/primitives'

const nullableDate = isoDateSchema.nullable().optional()

export const monthlyQuerySchema = z
  .object({ start_date: nullableDate, end_date: nullableDate })
  .strict()
  .superRefine((value, context) => {
    if (value.start_date && value.end_date && value.start_date > value.end_date) {
      context.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: 'end_date must not precede start_date',
      })
    }
  })

const paginationFields = {
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().nonnegative().optional(),
  sort_order: z.enum(['asc', 'desc']).optional(),
} as const

export const categoryQuerySchema = z
  .object({
    ...paginationFields,
    sort_by: z
      .enum([
        'total_sales',
        'items_sold',
        'total_orders',
        'avg_item_price',
        'sales_rank',
        'category_name',
      ])
      .optional(),
  })
  .strict()

export const sellerQuerySchema = z
  .object({
    ...paginationFields,
    sort_by: z
      .enum([
        'total_sales',
        'items_sold',
        'total_orders',
        'avg_order_value',
        'delay_rate',
        'sales_rank',
        'seller_id',
      ])
      .optional(),
  })
  .strict()

export function validateQuery<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new ApiClientError('Invalid API query parameters', {
      kind: 'parameter',
      cause: result.error,
    })
  }
  return result.data
}
