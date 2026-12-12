import { z } from 'zod'

import { nonEmptyStringSchema } from '@/api/schemas/primitives'

export const errorCodeSchema = z.union([
  z.enum([
    'ANALYTICS_DATABASE_UNAVAILABLE',
    'ANALYTICS_DATA_UNAVAILABLE',
    'INTERNAL_SERVER_ERROR',
    'INVALID_DATE_RANGE',
    'ML_INSIGHTS_UNAVAILABLE',
    'VALIDATION_ERROR',
  ]),
  z.string().regex(/^HTTP_[1-5]\d{2}$/),
])

export const errorDetailSchema = z
  .object({
    location: nonEmptyStringSchema,
    type: nonEmptyStringSchema,
  })
  .strict()

const errorBodyFields = {
  code: errorCodeSchema,
  message: nonEmptyStringSchema,
  request_id: nonEmptyStringSchema,
} as const

const errorBodySchema = z.union([
  z.object(errorBodyFields).strict(),
  z
    .object({
      ...errorBodyFields,
      details: z.array(errorDetailSchema).nullable(),
    })
    .strict(),
])

export const normalizedErrorResponseSchema = z
  .object({ error: errorBodySchema })
  .strict()
