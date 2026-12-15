import type { MLLimitationsResponse } from '@/api/contracts/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type Governance = MLLimitationsResponse['meta']['governance']

const permanentGovernance = {
  experimental_evaluation: 'GO',
  generalization: 'NO-GO',
  production_readiness: 'NO-GO',
  holdout_locked: true,
  inference_enabled: false,
  operational_use_allowed: false,
} as const satisfies Governance

export function MlGovernanceDecisions({
  governance = permanentGovernance,
}: {
  governance?: Governance | undefined
}) {
  const decisions = [
    ['Generalization', governance.generalization],
    ['Production Readiness', governance.production_readiness],
    [
      'Experimental evaluation',
      `${governance.experimental_evaluation} — historical procedure only`,
    ],
    ['Final holdout', governance.holdout_locked ? 'Locked' : 'Unlocked'],
    ['Inference', governance.inference_enabled ? 'Enabled' : 'Disabled'],
    ['Operational use', governance.operational_use_allowed ? 'Allowed' : 'Prohibited'],
  ] as const

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 id="ml-governance-heading" className="text-lg">
            ML Governance &amp; Limitations
          </h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {decisions.map(([label, value]) => (
            <div key={label} className="rounded-md border p-3">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-1 font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">
          These frozen experimental results support historical interpretation only. They
          provide no performance guarantee, future predictions, evidence of validated
          generalization, or authorization for production deployment.
        </p>
      </CardContent>
    </Card>
  )
}

function Notices({ items }: { items: MLLimitationsResponse['data']['limitations'] }) {
  return (
    <ul className="space-y-2">
      {items.map(({ code, message }, index) => (
        <li key={`${code}-${index}`} className="rounded-md border p-3">
          <p className="text-xs font-semibold wrap-anywhere">{code}</p>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        </li>
      ))}
    </ul>
  )
}

export function MlPublishedNotices({ report }: { report: MLLimitationsResponse }) {
  return (
    <>
      <h3 className="font-medium">Historical limitations</h3>
      <Notices items={report.data.limitations} />
      <details className="space-y-3">
        <summary className="cursor-pointer font-medium">Canonical warnings</summary>
        <Notices items={report.meta.warnings} />
      </details>
    </>
  )
}
