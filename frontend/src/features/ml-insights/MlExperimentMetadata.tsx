import type {
  MLEvaluationSummaryResponse,
  MLMetadataResponse,
} from '@/api/contracts/types'
import { formatMlRatio } from '@/lib/format'

const count = new Intl.NumberFormat('en-US')

function Facts({ items }: { items: readonly (readonly [string, string | number])[] }) {
  return (
    <dl className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-medium wrap-anywhere tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function MlExperimentMetadata({
  report,
  period,
}: {
  report: MLMetadataResponse
  period: MLEvaluationSummaryResponse['data']['period'] | undefined
}) {
  const {
    model,
    prediction_objective: objective,
    feature_contract: features,
    populations,
    alert_policy: policy,
    calibration,
  } = report.data
  const { supervised, final_training: training } = populations
  const { meta } = report

  return (
    <>
      <Facts
        items={[
          ['Historical model version', model.version],
          ['Algorithm', model.algorithm],
          [
            'Experimental evaluation status',
            `${meta.governance.experimental_evaluation} — historical procedure only`,
          ],
          ['API version', meta.api_version],
          ['Snapshot schema version', meta.snapshot_schema_version],
          ['Feature contract version', features.version],
          [
            'Evaluation window (end exclusive)',
            period ? `${period.start} – ${period.end_exclusive}` : 'Not available',
          ],
          ['Historical class weighting', model.configuration.class_weight],
          ['Historical random state', model.configuration.random_state],
        ]}
      />
      <details className="space-y-3 rounded-lg border p-3">
        <summary className="cursor-pointer font-medium">
          Objective, populations and historical policy
        </summary>
        <p className="text-sm text-muted-foreground">{objective.target_definition}</p>
        <Facts
          items={[
            ['Target', objective.target],
            ['Historical task', objective.task_type],
            ['Theoretical decision point', objective.intended_prediction_time],
            [
              'Positive class',
              `${objective.positive_class.value} · ${objective.positive_class.meaning}`,
            ],
            [
              'Negative class',
              `${objective.negative_class.value} · ${objective.negative_class.meaning}`,
            ],
            ['Supervised population selection', supervised.selection],
            ['Supervised orders', count.format(supervised.total_orders)],
            ['Supervised on-time orders', count.format(supervised.on_time_orders)],
            ['Supervised delayed orders', count.format(supervised.delayed_orders)],
            ['Excluded orders', count.format(supervised.excluded_orders)],
            ['Final training orders (historical)', count.format(training.total_orders)],
            [
              'Final training delayed orders (historical)',
              count.format(training.delayed_orders),
            ],
            ['Purchase cutoff (exclusive)', training.purchase_cutoff_exclusive],
            ['Label cutoff (exclusive)', training.label_cutoff_exclusive],
            ['Label maturity rule', training.label_maturity_rule],
            ['Score type', model.score_type],
            ['Calibration status', calibration.status],
            ['Score interpretation', calibration.score_interpretation],
            ['Retrospective policy', policy.name],
            ['Policy capacity', formatMlRatio(policy.capacity_fraction)],
            ['Policy scope', policy.scope],
            ['Selection count rule', policy.selection_count_rule],
            ['Score order', policy.score_order],
            ['Tie breaker', policy.tie_breaker],
          ]}
        />
      </details>
      <details className="space-y-3 rounded-lg border p-3">
        <summary className="cursor-pointer font-medium">
          Feature contract and published provenance
        </summary>
        <p className="text-sm text-muted-foreground">{features.availability_scope}</p>
        <Facts
          items={[
            ['Historical feature granularity', features.grain],
            ['Number of features', features.feature_count],
          ]}
        />
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {features.features.map((feature) => (
            <li
              key={feature.name}
              className="min-w-0 rounded-md border p-2 wrap-anywhere"
            >
              <p className="font-medium">{feature.name}</p>
              <p className="text-sm text-muted-foreground">
                {feature.dtype} · {feature.nullable ? 'Nullable' : 'Non-nullable'}
              </p>
            </li>
          ))}
        </ul>
        <Facts
          items={[
            ['Phase 5 source commit', meta.provenance.phase_5_source_commit],
            ['Candidate SHA-256', meta.provenance.candidate_sha256],
            ['Protocol SHA-256', meta.provenance.protocol_sha256],
            ['Hash verification scope', meta.provenance.hash_verification_scope],
          ]}
        />
      </details>
    </>
  )
}
