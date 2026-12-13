const analyticsMeta = {
  scope: 'all_time',
  percentage_scale: '0-100',
  decimal_serialization: 'string',
}
const periodMeta = { ...analyticsMeta, start_date: null, end_date: null }

export const analyticsFixtures = {
  overview: {
    data: {
      total_orders: 0,
      delivered_orders: 0,
      orders_with_items: 0,
      total_sales: '1234567890.123456789',
      total_product_revenue: '0.00',
      total_freight: '0.00',
      avg_order_value: null,
      total_payments: '0.00',
      delayed_orders: 0,
      delay_rate: null,
      avg_delivery_days: null,
      total_reviews: 0,
      avg_review_score: null,
      satisfaction_rate: null,
    },
    meta: analyticsMeta,
  },
  sales: {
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
        sales_growth_pct: '-1.00',
      },
    ],
    meta: periodMeta,
  },
  categories: {
    data: [],
    meta: {
      ...analyticsMeta,
      limit: 20,
      offset: 0,
      sort_by: 'total_sales',
      sort_order: 'desc',
    },
  },
  sellers: {
    data: [],
    meta: {
      ...analyticsMeta,
      limit: 20,
      offset: 0,
      sort_by: 'total_sales',
      sort_order: 'desc',
    },
  },
  delivery: {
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
        on_time_rate: '100',
        avg_delivery_days: '3.5',
        avg_delivery_delay_days: '-1.0',
      },
    ],
    meta: periodMeta,
  },
  reviews: {
    data: [
      {
        review_month: '2018-01-01',
        total_reviews: 1,
        reviewed_orders: 1,
        positive_reviews: 1,
        negative_reviews: 0,
        neutral_reviews: 0,
        avg_review_score: '5',
        avg_response_days: null,
        reviews_with_message: 0,
        reviews_for_delayed_orders: 0,
        reviews_for_on_time_orders: 1,
        satisfaction_rate: '100',
        dissatisfaction_rate: '0',
        message_rate: '0',
      },
    ],
    meta: periodMeta,
  },
  deliverySatisfaction: {
    data: [
      {
        delivery_status: 'on_time',
        total_reviews: 1,
        reviewed_orders: 1,
        avg_review_score: '5',
        positive_reviews: 1,
        negative_reviews: 0,
        satisfaction_rate: '100',
        dissatisfaction_rate: '0',
      },
    ],
    meta: analyticsMeta,
  },
} as const

const governance = {
  experimental_evaluation: 'GO',
  generalization: 'NO-GO',
  production_readiness: 'NO-GO',
  holdout_locked: true,
  inference_enabled: false,
  operational_use_allowed: false,
}
const warningPairs = [
  [
    'HISTORICAL_EXPERIMENT_ONLY',
    'This API exposes frozen historical experimental results only.',
  ],
  [
    'EXPERIMENTAL_GO_SCOPE',
    'Experimental Evaluation GO means that the frozen evaluation procedure is technically interpretable; it is not approval of model performance, generalization, or production use.',
  ],
  [
    'UNCALIBRATED_RAW_SCORES',
    'The recorded raw scores are uncalibrated ranking scores and must not be interpreted as reliable delay estimates.',
  ],
  [
    'RETROSPECTIVE_MONTHLY_POLICY',
    'The recorded Top 10% policy was evaluated retrospectively on complete monthly batches and does not support single-order decisions.',
  ],
  [
    'WEAK_TEMPORAL_GENERALIZATION',
    'Generalization was weak and temporally unstable; the final decision is NO-GO.',
  ],
  [
    'DELIVERED_ORDER_SELECTION_BIAS',
    'The supervised population includes only orders that were ultimately delivered and evaluable.',
  ],
  [
    'NO_OPERATIONAL_VALIDATION',
    'No business-cost, live-environment, or operational intervention validation was completed.',
  ],
  [
    'NO_REAL_TIME_INFERENCE',
    'This API does not load a model and does not provide real-time or batch inference.',
  ],
  [
    'NO_PRODUCTION_AUTHORIZATION',
    'The historical candidate is not authorized for production use, automated alerts, or operational decisions.',
  ],
] as const
const warnings = warningPairs.map(([code, message]) => ({ code, message }))
const provenance = {
  phase_5_source_commit: 'fc4ebdd9a72ab196987de4fa693b4f262773a7b6',
  candidate_sha256: '92e0d37821dc16c16063d7600ed6ee4488642c50e2496e139482ac83b45a6e48',
  protocol_sha256: '435bb744b9f8d2a409ca3889e2c44ec78ab995fb1689849643d20996998c8e22',
  hash_verification_scope: 'Synthetic contract fixture.',
  authoritative_sources: [
    { path: 'docs/PHASE_5_MACHINE_LEARNING.md', references: ['Synthetic fixture'] },
  ],
}
const meta = {
  historical: true,
  api_version: 'v1',
  snapshot_schema_version: '1.0.0',
  ratio_scale: '0-1',
  numeric_serialization: 'number',
  governance,
  warnings,
  provenance,
}
const policy = {
  name: 'monthly_top_10_percent',
  capacity_fraction: 0.1,
  scope: 'retrospective_complete_monthly_batch',
  selection_count_rule: 'ceil(batch_size * 0.10)',
  score_order: 'descending',
  tie_breaker: 'order_id_ascending',
  single_order_decision_supported: false,
  real_time_supported: false,
}
const features = [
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
const monthly = ['2018-05', '2018-06', '2018-07', '2018-08'].map((period) => ({
  period,
  total_orders: 10,
  delayed_orders: 1,
  prevalence: 0.1,
  average_precision: 0.2,
  roc_auc: 0.6,
  brier_score: 0.1,
  ece: 0.1,
  top_10_percent: { alerts: 1, true_positives: 1, precision: 1, recall: 1, lift: 10.5 },
}))

export const mlFixtures = {
  metadata: {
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
        features: features.map(([name, dtype, nullable, theoretical_availability]) => ({
          name,
          dtype,
          source_description: 'Synthetic.',
          transformation: 'None.',
          theoretical_availability,
          operational_availability_validated: false,
          nullable,
          missing_value_policy: 'Synthetic policy.',
        })),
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
      alert_policy: policy,
      calibration: {
        status: 'uncalibrated_raw',
        score_interpretation: 'ranking_score_only_not_a_reliable_probability',
      },
    },
    meta,
  },
  summary: {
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
      alert_policy: policy,
    },
    meta,
  },
  monthly: {
    data: monthly,
    meta: { ...meta, period_format: 'YYYY-MM', ordering: 'ascending' },
  },
  limitations: {
    data: {
      limitations: [
        { code: 'HOLDOUT_REUSE_PROHIBITED', message: 'Synthetic holdout prohibition.' },
      ],
    },
    meta,
  },
} as const

export const healthFixtures = {
  live: { status: 'ok', service: 'api', version: '0.1.0' },
  ready: { status: 'ready', database: 'available' },
  unavailable: { status: 'not_ready', database: 'unavailable' },
} as const
