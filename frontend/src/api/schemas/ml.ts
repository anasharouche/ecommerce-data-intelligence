import { z } from 'zod'

import {
  finiteNumberSchema,
  nonEmptyStringSchema,
  nonNegativeIntegerSchema,
  nonNegativeMetricSchema,
  positiveIntegerSchema,
  ratioSchema,
  yearMonthSchema,
} from '@/api/schemas/primitives'

const canonicalWarnings = [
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
] as const

const expectedFeatures = [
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

const publicationNoticeSchema = z
  .object({
    code: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
    message: nonEmptyStringSchema,
  })
  .strict()

const canonicalWarningsSchema = z
  .array(publicationNoticeSchema)
  .length(9)
  .superRefine((value, context) => {
    if (JSON.stringify(value) !== JSON.stringify(canonicalWarnings)) {
      context.addIssue({
        code: 'custom',
        message: 'Warnings differ from the canonical contract',
      })
    }
  })

const governanceSchema = z
  .object({
    experimental_evaluation: z.literal('GO'),
    generalization: z.literal('NO-GO'),
    production_readiness: z.literal('NO-GO'),
    holdout_locked: z.literal(true),
    inference_enabled: z.literal(false),
    operational_use_allowed: z.literal(false),
  })
  .strict()

const authoritativeSourceSchema = z
  .object({
    path: nonEmptyStringSchema.refine(
      (value) =>
        !value.includes('\\') &&
        !value.startsWith('/') &&
        !value.startsWith('//') &&
        !/^[A-Za-z]:/.test(value) &&
        !value.split('/').includes('..') &&
        !/^[a-z][a-z\d+.-]*:/i.test(value),
      { message: 'Expected a repository-relative POSIX path' },
    ),
    references: z.array(nonEmptyStringSchema).min(1),
  })
  .strict()

const provenanceSchema = z
  .object({
    phase_5_source_commit: z.literal('fc4ebdd9a72ab196987de4fa693b4f262773a7b6'),
    candidate_sha256: z.literal(
      '92e0d37821dc16c16063d7600ed6ee4488642c50e2496e139482ac83b45a6e48',
    ),
    protocol_sha256: z.literal(
      '435bb744b9f8d2a409ca3889e2c44ec78ab995fb1689849643d20996998c8e22',
    ),
    hash_verification_scope: nonEmptyStringSchema,
    authoritative_sources: z.array(authoritativeSourceSchema).min(1),
  })
  .strict()

const responseMetaFields = {
  historical: z.literal(true),
  api_version: z.literal('v1'),
  snapshot_schema_version: z.literal('1.0.0'),
  ratio_scale: z.literal('0-1'),
  numeric_serialization: z.literal('number'),
  governance: governanceSchema,
  warnings: canonicalWarningsSchema,
  provenance: provenanceSchema,
} as const

const responseMetaSchema = z.object(responseMetaFields).strict()
const monthlyResponseMetaSchema = z
  .object({
    ...responseMetaFields,
    period_format: z.literal('YYYY-MM'),
    ordering: z.literal('ascending'),
  })
  .strict()

const historicalModelSchema = z
  .object({
    version: z.literal('strict_v1_logistic_top10_v1'),
    algorithm: z.literal('LogisticRegression'),
    configuration: z
      .object({ class_weight: z.literal('balanced'), random_state: z.literal(42) })
      .strict(),
    score_type: z.literal('uncalibrated_raw_ranking_score'),
  })
  .strict()

const predictionObjectiveSchema = z
  .object({
    target: z.literal('is_delayed'),
    task_type: z.literal('binary_classification_for_risk_ranking'),
    positive_class: z
      .object({
        value: z.literal(1),
        meaning: z.literal('Delivered after the estimated delivery calendar date.'),
      })
      .strict(),
    negative_class: z
      .object({
        value: z.literal(0),
        meaning: z.literal(
          'Delivered on or before the estimated delivery calendar date.',
        ),
      })
      .strict(),
    intended_prediction_time: z.literal('order_creation'),
    target_definition: z.literal(
      '1 when the actual delivery calendar date is after the estimated delivery calendar date, otherwise 0.',
    ),
  })
  .strict()

const historicalFeatureSchema = z
  .object({
    name: nonEmptyStringSchema,
    dtype: nonEmptyStringSchema,
    source_description: nonEmptyStringSchema,
    transformation: nonEmptyStringSchema,
    theoretical_availability: z.enum([
      'available_at_order_creation',
      'deterministic_shipping_zip_prefix_lookup',
    ]),
    operational_availability_validated: z.literal(false),
    nullable: z.boolean(),
    missing_value_policy: nonEmptyStringSchema,
  })
  .strict()

const featureContractSchema = z
  .object({
    version: z.literal('strict_v1.0.0'),
    grain: z.literal('one_order'),
    feature_count: z.literal(9),
    availability_scope: z.literal(
      'Available or computable at order creation under the documented historical assumptions; operational availability has not been validated.',
    ),
    features: z.array(historicalFeatureSchema).length(9),
  })
  .strict()
  .superRefine((value, context) => {
    const actual = value.features.map((feature) => [
      feature.name,
      feature.dtype,
      feature.nullable,
      feature.theoretical_availability,
    ])
    if (JSON.stringify(actual) !== JSON.stringify(expectedFeatures)) {
      context.addIssue({ code: 'custom', message: 'Features differ from strict V1' })
    }
  })

const populationsSchema = z
  .object({
    supervised: z
      .object({
        total_orders: nonNegativeIntegerSchema,
        on_time_orders: nonNegativeIntegerSchema,
        delayed_orders: nonNegativeIntegerSchema,
        excluded_orders: nonNegativeIntegerSchema,
        selection: z.literal('delivered_and_evaluable_orders_only'),
      })
      .strict(),
    final_training: z
      .object({
        total_orders: positiveIntegerSchema,
        delayed_orders: nonNegativeIntegerSchema,
        purchase_cutoff_exclusive: z.literal('2018-02-01'),
        label_cutoff_exclusive: z.literal('2018-02-01'),
        label_maturity_rule: z.literal(
          'Purchase and delivery label were both observed before the cutoff.',
        ),
      })
      .strict(),
  })
  .strict()

const alertPolicySchema = z
  .object({
    name: z.literal('monthly_top_10_percent'),
    capacity_fraction: z.literal(0.1),
    scope: z.literal('retrospective_complete_monthly_batch'),
    selection_count_rule: z.literal('ceil(batch_size * 0.10)'),
    score_order: z.literal('descending'),
    tie_breaker: z.literal('order_id_ascending'),
    single_order_decision_supported: z.literal(false),
    real_time_supported: z.literal(false),
  })
  .strict()

const calibrationSchema = z
  .object({
    status: z.literal('uncalibrated_raw'),
    score_interpretation: z.literal('ranking_score_only_not_a_reliable_probability'),
  })
  .strict()

const evaluationPeriodSchema = z
  .object({
    start: z.literal('2018-05-01'),
    end_exclusive: z.literal('2018-09-01'),
    months: z.tuple([
      z.literal('2018-05'),
      z.literal('2018-06'),
      z.literal('2018-07'),
      z.literal('2018-08'),
    ]),
  })
  .strict()

const evaluationPopulationSchema = z
  .object({
    total_orders: positiveIntegerSchema,
    delayed_orders: nonNegativeIntegerSchema,
    on_time_orders: nonNegativeIntegerSchema,
    prevalence: ratioSchema,
  })
  .strict()

const globalMetricsSchema = z
  .object({
    average_precision: ratioSchema,
    roc_auc: ratioSchema,
    brier_score: ratioSchema,
    log_loss: nonNegativeMetricSchema,
    ece: ratioSchema,
  })
  .strict()

const globalTopTenPercentSchema = z
  .object({
    aggregation: z.literal('retrospective_monthly_selections_concatenated'),
    alerts: nonNegativeIntegerSchema,
    alert_rate: ratioSchema,
    true_positives: nonNegativeIntegerSchema,
    false_positives: nonNegativeIntegerSchema,
    false_negatives: nonNegativeIntegerSchema,
    precision: ratioSchema,
    recall: ratioSchema,
    lift: nonNegativeMetricSchema,
  })
  .strict()

const monthlyTopTenPercentSchema = z
  .object({
    alerts: nonNegativeIntegerSchema,
    true_positives: nonNegativeIntegerSchema,
    precision: ratioSchema,
    recall: ratioSchema,
    lift: nonNegativeMetricSchema,
  })
  .strict()

const monthlyEvaluationSchema = z
  .object({
    period: yearMonthSchema,
    total_orders: positiveIntegerSchema,
    delayed_orders: nonNegativeIntegerSchema,
    prevalence: ratioSchema,
    average_precision: ratioSchema,
    roc_auc: ratioSchema,
    brier_score: ratioSchema,
    ece: ratioSchema,
    top_10_percent: monthlyTopTenPercentSchema,
  })
  .strict()

export const mlMetadataResponseSchema = z
  .object({
    data: z
      .object({
        model: historicalModelSchema,
        prediction_objective: predictionObjectiveSchema,
        feature_contract: featureContractSchema,
        populations: populationsSchema,
        alert_policy: alertPolicySchema,
        calibration: calibrationSchema,
      })
      .strict(),
    meta: responseMetaSchema,
  })
  .strict()

export const mlEvaluationSummaryResponseSchema = z
  .object({
    data: z
      .object({
        period: evaluationPeriodSchema,
        population: evaluationPopulationSchema,
        global_metrics: globalMetricsSchema,
        top_10_percent: globalTopTenPercentSchema,
        alert_policy: alertPolicySchema,
      })
      .strict(),
    meta: responseMetaSchema,
  })
  .strict()

export const mlMonthlyEvaluationResponseSchema = z
  .object({
    data: z.array(monthlyEvaluationSchema).length(4),
    meta: monthlyResponseMetaSchema,
  })
  .strict()
  .superRefine((value, context) => {
    const periods = value.data.map((row) => row.period)
    if (
      JSON.stringify(periods) !==
      JSON.stringify(['2018-05', '2018-06', '2018-07', '2018-08'])
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Monthly periods are incomplete or unordered',
      })
    }
  })

export const mlLimitationsResponseSchema = z
  .object({
    data: z
      .object({
        limitations: z.array(publicationNoticeSchema).min(1),
      })
      .strict(),
    meta: responseMetaSchema,
  })
  .strict()

export const mlFiniteNumberSchema = finiteNumberSchema
