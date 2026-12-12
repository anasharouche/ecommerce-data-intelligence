import { z } from 'zod'

import { nonEmptyStringSchema } from '@/api/schemas/primitives'

// Runtime evidence confirms that liveness always includes its defaulted status.
export const livenessResponseSchema = z
  .object({
    status: z.literal('ok'),
    service: nonEmptyStringSchema,
    version: nonEmptyStringSchema,
  })
  .strict()

export const readinessResponseSchema = z
  .object({
    status: z.literal('ready'),
    database: z.literal('available'),
  })
  .strict()

export const readinessUnavailableResponseSchema = z
  .object({
    status: z.literal('not_ready'),
    database: z.literal('unavailable'),
  })
  .strict()
