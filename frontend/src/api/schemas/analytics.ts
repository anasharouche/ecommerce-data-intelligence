import { z } from 'zod'

import {
  decimalStringSchema,
  isoDateSchema,
  nonEmptyStringSchema,
  nonNegativeIntegerSchema,
  percentageStringSchema,
  positiveIntegerSchema,
} from '@/api/schemas/primitives'

const analyticsMetaFields = {
  scope: z.enum(['all_time', 'filtered_period']),
  percentage_scale: z.literal('0-100'),
  decimal_serialization: z.literal('string'),
} as const

export const analyticsMetaSchema = z.object(analyticsMetaFields).strict()

export const periodMetaSchema = z
  .object({
    ...analyticsMetaFields,
    start_date: isoDateSchema.nullable(),
    end_date: isoDateSchema.nullable(),
  })
  .strict()

const categorySortSchema = z.enum([
  'total_sales',
  'items_sold',
  'total_orders',
  'avg_item_price',
  'sales_rank',
  'category_name',
])

const sellerSortSchema = z.enum([
  'total_sales',
  'items_sold',
  'total_orders',
  'avg_order_value',
  'delay_rate',
  'sales_rank',
  'seller_id',
])

const paginationMetaSchema = <T extends z.ZodType>(sortBy: T) =>
  z
    .object({
      ...analyticsMetaFields,
      limit: z.number().int().min(1).max(100),
      offset: nonNegativeIntegerSchema,
      sort_by: sortBy,
      sort_order: z.enum(['asc', 'desc']),
    })
    .strict()

const globalKpisSchema = z
  .object({
    total_orders: nonNegativeIntegerSchema,
    delivered_orders: nonNegativeIntegerSchema,
    orders_with_items: nonNegativeIntegerSchema,
    total_sales: decimalStringSchema,
    total_product_revenue: decimalStringSchema,
    total_freight: decimalStringSchema,
    avg_order_value: decimalStringSchema.nullable(),
    total_payments: decimalStringSchema,
    delayed_orders: nonNegativeIntegerSchema,
    delay_rate: percentageStringSchema.nullable(),
    avg_delivery_days: decimalStringSchema.nullable(),
    total_reviews: nonNegativeIntegerSchema,
    avg_review_score: decimalStringSchema.nullable(),
    satisfaction_rate: percentageStringSchema.nullable(),
  })
  .strict()

const monthlySalesSchema = z
  .object({
    sales_month: isoDateSchema,
    total_orders: nonNegativeIntegerSchema,
    delivered_orders: nonNegativeIntegerSchema,
    orders_with_items: nonNegativeIntegerSchema,
    product_revenue: decimalStringSchema,
    freight_revenue: decimalStringSchema,
    total_sales: decimalStringSchema,
    avg_order_value: decimalStringSchema.nullable(),
    sales_growth_pct: decimalStringSchema.nullable(),
  })
  .strict()

const categorySalesSchema = z
  .object({
    category_name: nonEmptyStringSchema,
    items_sold: nonNegativeIntegerSchema,
    total_orders: nonNegativeIntegerSchema,
    distinct_products: nonNegativeIntegerSchema,
    product_revenue: decimalStringSchema,
    freight_revenue: decimalStringSchema,
    total_sales: decimalStringSchema,
    avg_item_price: decimalStringSchema.nullable(),
    sales_share_pct: percentageStringSchema.nullable(),
    sales_rank: positiveIntegerSchema,
  })
  .strict()

const sellerPerformanceSchema = z
  .object({
    seller_id: nonEmptyStringSchema,
    seller_city: nonEmptyStringSchema,
    seller_state: nonEmptyStringSchema,
    total_orders: nonNegativeIntegerSchema,
    items_sold: nonNegativeIntegerSchema,
    product_revenue: decimalStringSchema,
    freight_revenue: decimalStringSchema,
    total_sales: decimalStringSchema,
    avg_order_value: decimalStringSchema.nullable(),
    delivered_orders: nonNegativeIntegerSchema,
    evaluated_orders: nonNegativeIntegerSchema,
    delayed_orders: nonNegativeIntegerSchema,
    delay_rate: percentageStringSchema.nullable(),
    sales_share_pct: percentageStringSchema.nullable(),
    sales_rank: positiveIntegerSchema,
  })
  .strict()

const deliveryPerformanceSchema = z
  .object({
    purchase_month: isoDateSchema,
    total_orders: nonNegativeIntegerSchema,
    delivered_orders: nonNegativeIntegerSchema,
    evaluated_orders: nonNegativeIntegerSchema,
    delayed_orders: nonNegativeIntegerSchema,
    on_time_orders: nonNegativeIntegerSchema,
    unknown_delivery_status: nonNegativeIntegerSchema,
    delay_rate: percentageStringSchema.nullable(),
    on_time_rate: percentageStringSchema.nullable(),
    avg_delivery_days: decimalStringSchema.nullable(),
    avg_delivery_delay_days: decimalStringSchema.nullable(),
  })
  .strict()

const customerSatisfactionSchema = z
  .object({
    review_month: isoDateSchema,
    total_reviews: nonNegativeIntegerSchema,
    reviewed_orders: nonNegativeIntegerSchema,
    positive_reviews: nonNegativeIntegerSchema,
    negative_reviews: nonNegativeIntegerSchema,
    neutral_reviews: nonNegativeIntegerSchema,
    avg_review_score: decimalStringSchema.nullable(),
    avg_response_days: decimalStringSchema.nullable(),
    reviews_with_message: nonNegativeIntegerSchema,
    reviews_for_delayed_orders: nonNegativeIntegerSchema,
    reviews_for_on_time_orders: nonNegativeIntegerSchema,
    satisfaction_rate: percentageStringSchema.nullable(),
    dissatisfaction_rate: percentageStringSchema.nullable(),
    message_rate: percentageStringSchema.nullable(),
  })
  .strict()

const deliverySatisfactionSchema = z
  .object({
    delivery_status: z.enum(['delayed', 'on_time', 'unknown']),
    total_reviews: nonNegativeIntegerSchema,
    reviewed_orders: nonNegativeIntegerSchema,
    avg_review_score: decimalStringSchema.nullable(),
    positive_reviews: nonNegativeIntegerSchema,
    negative_reviews: nonNegativeIntegerSchema,
    satisfaction_rate: percentageStringSchema.nullable(),
    dissatisfaction_rate: percentageStringSchema.nullable(),
  })
  .strict()

export const overviewResponseSchema = z
  .object({ data: globalKpisSchema, meta: analyticsMetaSchema })
  .strict()
export const monthlySalesResponseSchema = z
  .object({ data: z.array(monthlySalesSchema), meta: periodMetaSchema })
  .strict()
export const categorySalesResponseSchema = z
  .object({
    data: z.array(categorySalesSchema),
    meta: paginationMetaSchema(categorySortSchema),
  })
  .strict()
export const sellerPerformanceResponseSchema = z
  .object({
    data: z.array(sellerPerformanceSchema),
    meta: paginationMetaSchema(sellerSortSchema),
  })
  .strict()
export const deliveryPerformanceResponseSchema = z
  .object({ data: z.array(deliveryPerformanceSchema), meta: periodMetaSchema })
  .strict()
export const customerSatisfactionResponseSchema = z
  .object({ data: z.array(customerSatisfactionSchema), meta: periodMetaSchema })
  .strict()
export const deliverySatisfactionResponseSchema = z
  .object({ data: z.array(deliverySatisfactionSchema), meta: analyticsMetaSchema })
  .strict()
