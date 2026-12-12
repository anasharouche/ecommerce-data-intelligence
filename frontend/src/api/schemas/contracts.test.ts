import { describe, expect, it } from 'vitest'

import {
  categorySalesResponseSchema,
  customerSatisfactionResponseSchema,
  deliveryPerformanceResponseSchema,
  deliverySatisfactionResponseSchema,
  monthlySalesResponseSchema,
  overviewResponseSchema,
  sellerPerformanceResponseSchema,
} from '@/api/schemas/analytics'
import { normalizedErrorResponseSchema } from '@/api/schemas/errors'
import {
  livenessResponseSchema,
  readinessResponseSchema,
  readinessUnavailableResponseSchema,
} from '@/api/schemas/health'
import {
  mlEvaluationSummaryResponseSchema,
  mlLimitationsResponseSchema,
  mlMetadataResponseSchema,
  mlMonthlyEvaluationResponseSchema,
} from '@/api/schemas/ml'

// All business-looking values below are synthetic contract fixtures, not real KPIs.
const analyticsMeta = {
  scope: 'all_time',
  percentage_scale: '0-100',
  decimal_serialization: 'string',
}

const overviewFixture = {
  data: {
    total_orders: 0,
    delivered_orders: 0,
    orders_with_items: 0,
    total_sales: '1234567890.123456789',
    total_product_revenue: '100.00',
    total_freight: '0.00',
    avg_order_value: null,
    total_payments: '100.00',
    delayed_orders: 0,
    delay_rate: null,
    avg_delivery_days: null,
    total_reviews: 0,
    avg_review_score: null,
    satisfaction_rate: '0',
  },
  meta: analyticsMeta,
}

const monthlySalesFixture = {
  data: [
    {
      sales_month: '2018-01-01',
      total_orders: 1,
      delivered_orders: 1,
      orders_with_items: 1,
      product_revenue: '10.00',
      freight_revenue: '2.00',
      total_sales: '12.00',
      avg_order_value: '12.00',
      sales_growth_pct: '-12.50',
    },
  ],
  meta: { ...analyticsMeta, start_date: null, end_date: null },
}

const categoriesFixture = {
  data: [],
  meta: {
    ...analyticsMeta,
    limit: 20,
    offset: 0,
    sort_by: 'total_sales',
    sort_order: 'desc',
  },
}

const sellersFixture = {
  data: [
    {
      seller_id: 'synthetic-seller',
      seller_city: 'synthetic-city',
      seller_state: 'SP',
      total_orders: 1,
      items_sold: 1,
      product_revenue: '10.00',
      freight_revenue: '2.00',
      total_sales: '12.00',
      avg_order_value: '12.00',
      delivered_orders: 1,
      evaluated_orders: 1,
      delayed_orders: 0,
      delay_rate: '0',
      sales_share_pct: '0.01',
      sales_rank: 1,
    },
  ],
  meta: {
    ...analyticsMeta,
    limit: 20,
    offset: 0,
    sort_by: 'seller_id',
    sort_order: 'asc',
  },
}

const deliveryFixture = {
  data: [
    {
      purchase_month: '2018-01-01',
      total_orders: 1,
      delivered_orders: 1,
      evaluated_orders: 1,
      delayed_orders: 0,
      on_time_orders: 1,
      unknown_delivery_status: 0,
      delay_rate: '0',
      on_time_rate: '100.000',
      avg_delivery_days: '4.25',
      avg_delivery_delay_days: '-2.50',
    },
  ],
  meta: { ...analyticsMeta, start_date: '2018-01-01', end_date: '2018-01-01' },
}

const reviewsFixture = {
  data: [
    {
      review_month: '2018-01-01',
      total_reviews: 1,
      reviewed_orders: 1,
      positive_reviews: 1,
      negative_reviews: 0,
      neutral_reviews: 0,
      avg_review_score: '5.0',
      avg_response_days: null,
      reviews_with_message: 0,
      reviews_for_delayed_orders: 0,
      reviews_for_on_time_orders: 1,
      satisfaction_rate: '100',
      dissatisfaction_rate: '0',
      message_rate: '0',
    },
  ],
  meta: { ...analyticsMeta, start_date: null, end_date: null },
}

const deliverySatisfactionFixture = {
  data: [
    {
      delivery_status: 'on_time',
      total_reviews: 1,
      reviewed_orders: 1,
      avg_review_score: '5.0',
      positive_reviews: 1,
      negative_reviews: 0,
      satisfaction_rate: '100',
      dissatisfaction_rate: '0',
    },
  ],
  meta: analyticsMeta,
}

const governance = {
  experimental_evaluation: 'GO',
  generalization: 'NO-GO',
  production_readiness: 'NO-GO',
  holdout_locked: true,
  inference_enabled: false,
  operational_use_allowed: false,
}

const warnings = [
  {
    code: 'HISTORICAL_EXPERIMENT_ONLY',
    message: 'This API exposes frozen historical experimental results only.',
  },
  {
    code: 'EXPERIMENTAL_GO_SCOPE',
    message:
      'Experimental Evaluation GO means that the frozen evaluation procedure is technically interpretable; it is not approval of model performance, generalization, or production use.',
  },
  {
    code: 'UNCALIBRATED_RAW_SCORES',
    message:
      'The recorded raw scores are uncalibrated ranking scores and must not be interpreted as reliable delay estimates.',
  },
  {
    code: 'RETROSPECTIVE_MONTHLY_POLICY',
    message:
      'The recorded Top 10% policy was evaluated retrospectively on complete monthly batches and does not support single-order decisions.',
  },
  {
    code: 'WEAK_TEMPORAL_GENERALIZATION',
    message:
      'Generalization was weak and temporally unstable; the final decision is NO-GO.',
  },
  {
    code: 'DELIVERED_ORDER_SELECTION_BIAS',
    message:
      'The supervised population includes only orders that were ultimately delivered and evaluable.',
  },
  {
    code: 'NO_OPERATIONAL_VALIDATION',
    message:
      'No business-cost, live-environment, or operational intervention validation was completed.',
  },
  {
    code: 'NO_REAL_TIME_INFERENCE',
    message:
      'This API does not load a model and does not provide real-time or batch inference.',
  },
  {
    code: 'NO_PRODUCTION_AUTHORIZATION',
    message:
      'The historical candidate is not authorized for production use, automated alerts, or operational decisions.',
  },
]

const provenance = {
  phase_5_source_commit: 'fc4ebdd9a72ab196987de4fa693b4f262773a7b6',
  candidate_sha256: '92e0d37821dc16c16063d7600ed6ee4488642c50e2496e139482ac83b45a6e48',
  protocol_sha256: '435bb744b9f8d2a409ca3889e2c44ec78ab995fb1689849643d20996998c8e22',
  hash_verification_scope: 'Synthetic fixture uses documented provenance identifiers.',
  authoritative_sources: [
    { path: 'docs/PHASE_5_MACHINE_LEARNING.md', references: ['Synthetic fixture'] },
  ],
}

const mlMeta = {
  historical: true,
  api_version: 'v1',
  snapshot_schema_version: '1.0.0',
  ratio_scale: '0-1',
  numeric_serialization: 'number',
  governance,
  warnings,
  provenance,
}

const featureDefinitions = [
  ['purchase_hour', 'int8', false, 'available_at_order_creation'],
  ['purchase_day_of_week', 'int8', false, 'available_at_order_creation'],
  ['purchase_month', 'int8', false, 'available_at_order_creation'],
  ['purchase_quarter', 'int8', false, 'available_at_order_creation'],
  ['purchase_is_weekend', 'bool', false, 'available_at_order_creation'],
  ['customer_state', 'string', false, 'available_at_order_creation'],
  ['customer_latitude', 'Float64', true, 'deterministic_shipping_zip_prefix_lookup'],
  ['customer_longitude', 'Float64', true, 'deterministic_shipping_zip_prefix_lookup'],
  ['customer_has_gps', 'bool', false, 'deterministic_shipping_zip_prefix_lookup'],
] as const

const alertPolicy = {
  name: 'monthly_top_10_percent',
  capacity_fraction: 0.1,
  scope: 'retrospective_complete_monthly_batch',
  selection_count_rule: 'ceil(batch_size * 0.10)',
  score_order: 'descending',
  tie_breaker: 'order_id_ascending',
  single_order_decision_supported: false,
  real_time_supported: false,
}

const metadataFixture = {
  data: {
    model: {
      version: 'strict_v1_logistic_top10_v1',
      algorithm: 'LogisticRegression',
      configuration: { class_weight: 'balanced', random_state: 42 },
      score_type: 'uncalibrated_raw_ranking_score',
    },
    prediction_objective: {
      target: 'is_delayed',
      task_type: 'binary_classification_for_risk_ranking',
      positive_class: {
        value: 1,
        meaning: 'Delivered after the estimated delivery calendar date.',
      },
      negative_class: {
        value: 0,
        meaning: 'Delivered on or before the estimated delivery calendar date.',
      },
      intended_prediction_time: 'order_creation',
      target_definition:
        '1 when the actual delivery calendar date is after the estimated delivery calendar date, otherwise 0.',
    },
    feature_contract: {
      version: 'strict_v1.0.0',
      grain: 'one_order',
      feature_count: 9,
      availability_scope:
        'Available or computable at order creation under the documented historical assumptions; operational availability has not been validated.',
      features: featureDefinitions.map(
        ([name, dtype, nullable, theoreticalAvailability]) => ({
          name,
          dtype,
          source_description: 'Synthetic contract fixture.',
          transformation: 'No runtime transformation.',
          theoretical_availability: theoreticalAvailability,
          operational_availability_validated: false,
          nullable,
          missing_value_policy: 'Documented historical policy.',
        }),
      ),
    },
    populations: {
      supervised: {
        total_orders: 10,
        on_time_orders: 9,
        delayed_orders: 1,
        excluded_orders: 0,
        selection: 'delivered_and_evaluable_orders_only',
      },
      final_training: {
        total_orders: 5,
        delayed_orders: 1,
        purchase_cutoff_exclusive: '2018-02-01',
        label_cutoff_exclusive: '2018-02-01',
        label_maturity_rule:
          'Purchase and delivery label were both observed before the cutoff.',
      },
    },
    alert_policy: alertPolicy,
    calibration: {
      status: 'uncalibrated_raw',
      score_interpretation: 'ranking_score_only_not_a_reliable_probability',
    },
  },
  meta: mlMeta,
}

const summaryFixture = {
  data: {
    period: {
      start: '2018-05-01',
      end_exclusive: '2018-09-01',
      months: ['2018-05', '2018-06', '2018-07', '2018-08'],
    },
    population: {
      total_orders: 10,
      delayed_orders: 1,
      on_time_orders: 9,
      prevalence: 0.1,
    },
    global_metrics: {
      average_precision: 0.2,
      roc_auc: 0.6,
      brier_score: 0.1,
      log_loss: 1.2,
      ece: 0.1,
    },
    top_10_percent: {
      aggregation: 'retrospective_monthly_selections_concatenated',
      alerts: 4,
      alert_rate: 0.4,
      true_positives: 1,
      false_positives: 3,
      false_negatives: 0,
      precision: 0.25,
      recall: 1,
      lift: 2.5,
    },
    alert_policy: alertPolicy,
  },
  meta: mlMeta,
}

const monthlyFixture = {
  data: ['2018-05', '2018-06', '2018-07', '2018-08'].map((period) => ({
    period,
    total_orders: 10,
    delayed_orders: 1,
    prevalence: 0.1,
    average_precision: 0.2,
    roc_auc: 0.6,
    brier_score: 0.1,
    ece: 0.1,
    top_10_percent: {
      alerts: 1,
      true_positives: 1,
      precision: 1,
      recall: 1,
      lift: 10.5,
    },
  })),
  meta: { ...mlMeta, period_format: 'YYYY-MM', ordering: 'ascending' },
}

const limitationsFixture = {
  data: {
    limitations: [
      {
        code: 'HOLDOUT_REUSE_PROHIBITED',
        message: 'Synthetic fixture preserves the holdout prohibition.',
      },
    ],
  },
  meta: mlMeta,
}

describe('success response contracts', () => {
  it.each([
    ['overview', overviewResponseSchema, overviewFixture],
    ['monthly sales', monthlySalesResponseSchema, monthlySalesFixture],
    ['categories', categorySalesResponseSchema, categoriesFixture],
    ['sellers', sellerPerformanceResponseSchema, sellersFixture],
    ['delivery', deliveryPerformanceResponseSchema, deliveryFixture],
    ['reviews', customerSatisfactionResponseSchema, reviewsFixture],
    [
      'delivery satisfaction',
      deliverySatisfactionResponseSchema,
      deliverySatisfactionFixture,
    ],
    [
      'health live',
      livenessResponseSchema,
      { status: 'ok', service: 'api', version: '0.1.0' },
    ],
    [
      'health ready',
      readinessResponseSchema,
      { status: 'ready', database: 'available' },
    ],
    ['ML metadata', mlMetadataResponseSchema, metadataFixture],
    ['ML summary', mlEvaluationSummaryResponseSchema, summaryFixture],
    ['ML monthly', mlMonthlyEvaluationResponseSchema, monthlyFixture],
    ['ML limitations', mlLimitationsResponseSchema, limitationsFixture],
  ])('validates the %s endpoint fixture', (_name, schema, fixture) => {
    expect(schema.safeParse(fixture).success).toBe(true)
  })

  it('preserves exact decimal strings, nulls, zeroes, and valid negative decimals', () => {
    const overview = overviewResponseSchema.parse(overviewFixture)
    const monthly = monthlySalesResponseSchema.parse(monthlySalesFixture)
    const delivery = deliveryPerformanceResponseSchema.parse(deliveryFixture)
    expect(overview.data.total_sales).toBe('1234567890.123456789')
    expect(overview.data.avg_order_value).toBeNull()
    expect(overview.data.total_orders).toBe(0)
    expect(monthly.data[0]?.sales_growth_pct).toBe('-12.50')
    expect(delivery.data[0]?.avg_delivery_delay_days).toBe('-2.50')
  })

  it('keeps empty and paginated Analytics results valid', () => {
    const parsed = categorySalesResponseSchema.parse(categoriesFixture)
    expect(parsed.data).toEqual([])
    expect(parsed.meta).toMatchObject({ limit: 20, offset: 0 })
  })

  it('accepts ratios and nonnegative metrics greater than one in their proper fields', () => {
    expect(
      mlEvaluationSummaryResponseSchema.parse(summaryFixture).data.global_metrics
        .log_loss,
    ).toBe(1.2)
    expect(
      mlMonthlyEvaluationResponseSchema.parse(monthlyFixture).data[0]?.top_10_percent
        .lift,
    ).toBe(10.5)
  })

  it('accepts the normalized Analytics 422 and 503 contracts', () => {
    const validationError = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        request_id: 'synthetic-request-id',
        details: [{ location: 'query.limit', type: 'greater_than_equal' }],
      },
    }
    const unavailableError = {
      error: {
        code: 'ANALYTICS_DATA_UNAVAILABLE',
        message: 'Analytics data is temporarily unavailable',
        request_id: 'synthetic-request-id',
        details: null,
      },
    }
    expect(normalizedErrorResponseSchema.safeParse(validationError).success).toBe(true)
    expect(normalizedErrorResponseSchema.safeParse(unavailableError).success).toBe(true)
  })

  it('preserves every valid ML governance invariant', () => {
    const parsed = mlMetadataResponseSchema.parse(metadataFixture)
    expect(parsed.meta.governance).toEqual(governance)
  })
})

describe('negative contract validation', () => {
  it('rejects missing required fields and incorrect nullability', () => {
    expect(
      overviewResponseSchema.safeParse({ meta: analyticsMeta, data: {} }).success,
    ).toBe(false)
    expect(
      overviewResponseSchema.safeParse({
        ...overviewFixture,
        data: { ...overviewFixture.data, total_sales: null },
      }).success,
    ).toBe(false)
  })

  it('rejects decimal numbers and malformed decimal strings', () => {
    expect(
      overviewResponseSchema.safeParse({
        ...overviewFixture,
        data: { ...overviewFixture.data, total_sales: 12.34 },
      }).success,
    ).toBe(false)
    expect(
      overviewResponseSchema.safeParse({
        ...overviewFixture,
        data: { ...overviewFixture.data, total_sales: '1e3' },
      }).success,
    ).toBe(false)
  })

  it('rejects invalid dates and Analytics percentage scales', () => {
    expect(
      monthlySalesResponseSchema.safeParse({
        ...monthlySalesFixture,
        data: [{ ...monthlySalesFixture.data[0], sales_month: '2018-02-30' }],
      }).success,
    ).toBe(false)
    expect(
      overviewResponseSchema.safeParse({
        ...overviewFixture,
        data: { ...overviewFixture.data, delay_rate: '100.01' },
      }).success,
    ).toBe(false)
  })

  it('rejects invalid ML periods and non-finite numerical metrics', () => {
    expect(
      mlMonthlyEvaluationResponseSchema.safeParse({
        ...monthlyFixture,
        data: [
          { ...monthlyFixture.data[0], period: '2018-13' },
          ...monthlyFixture.data.slice(1),
        ],
      }).success,
    ).toBe(false)
    expect(
      mlEvaluationSummaryResponseSchema.safeParse({
        ...summaryFixture,
        data: {
          ...summaryFixture.data,
          global_metrics: { ...summaryFixture.data.global_metrics, log_loss: Infinity },
        },
      }).success,
    ).toBe(false)
  })

  it('rejects invalid pagination and negative Analytics counts', () => {
    expect(
      categorySalesResponseSchema.safeParse({
        ...categoriesFixture,
        meta: { ...categoriesFixture.meta, limit: 101 },
      }).success,
    ).toBe(false)
    expect(
      overviewResponseSchema.safeParse({
        ...overviewFixture,
        data: { ...overviewFixture.data, total_orders: -1 },
      }).success,
    ).toBe(false)
  })

  it('rejects invalid ML ratios, governance, and missing historical metadata', () => {
    expect(
      mlEvaluationSummaryResponseSchema.safeParse({
        ...summaryFixture,
        data: {
          ...summaryFixture.data,
          population: { ...summaryFixture.data.population, prevalence: 1.01 },
        },
      }).success,
    ).toBe(false)
    expect(
      mlMetadataResponseSchema.safeParse({
        ...metadataFixture,
        meta: {
          ...mlMeta,
          governance: { ...governance, production_readiness: 'GO' },
        },
      }).success,
    ).toBe(false)
    expect(
      mlMetadataResponseSchema.safeParse({ data: metadataFixture.data }).success,
    ).toBe(false)
  })

  it('rejects malformed normalized errors and keeps readiness 503 separate', () => {
    expect(
      normalizedErrorResponseSchema.safeParse({
        error: { code: 'UNKNOWN_CODE', message: 'No request identifier' },
      }).success,
    ).toBe(false)
    const readiness503 = { status: 'not_ready', database: 'unavailable' }
    const generic503 = {
      error: {
        code: 'ANALYTICS_DATABASE_UNAVAILABLE',
        message: 'Temporarily unavailable',
        request_id: 'synthetic-request-id',
      },
    }
    expect(readinessUnavailableResponseSchema.safeParse(readiness503).success).toBe(
      true,
    )
    expect(normalizedErrorResponseSchema.safeParse(readiness503).success).toBe(false)
    expect(normalizedErrorResponseSchema.safeParse(generic503).success).toBe(true)
    expect(readinessUnavailableResponseSchema.safeParse(generic503).success).toBe(false)
  })

  it('rejects unexpected response fields instead of silently discarding them', () => {
    expect(
      livenessResponseSchema.safeParse({
        status: 'ok',
        service: 'api',
        version: '0.1.0',
        undocumented: true,
      }).success,
    ).toBe(false)
  })
})
