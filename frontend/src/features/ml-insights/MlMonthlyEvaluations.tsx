import { lazy, Suspense } from 'react'

import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton'

import { displayMonthlyValue, type MonthlyEvaluation } from './monthly-values'

const MonthlyCharts = lazy(() => import('./MlMonthlyCharts'))

const columns = [
  ['Evaluated orders', 'count', (row) => row.total_orders],
  ['Delayed orders', 'count', (row) => row.delayed_orders],
  ['Delay prevalence (%)', 'percent', (row) => row.prevalence],
  ['Average precision', 'score', (row) => row.average_precision],
  ['ROC AUC', 'score', (row) => row.roc_auc],
  ['Brier score', 'score', (row) => row.brier_score],
  ['Expected calibration error', 'score', (row) => row.ece],
  ['Top 10% selected orders', 'count', (row) => row.top_10_percent.alerts],
  ['Top 10% true positives', 'count', (row) => row.top_10_percent.true_positives],
  ['Top 10% precision (%)', 'percent', (row) => row.top_10_percent.precision],
  ['Top 10% recall (%)', 'percent', (row) => row.top_10_percent.recall],
  ['Top 10% lift (×)', 'lift', (row) => row.top_10_percent.lift],
] as const satisfies readonly [
  string,
  Parameters<typeof displayMonthlyValue>[1],
  (row: MonthlyEvaluation) => number,
][]

export function MlMonthlyEvaluations({
  months,
}: {
  months: readonly MonthlyEvaluation[]
}) {
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Historical experimental results for delivered and evaluable orders. The Top 10%
        selection was simulated separately within each complete monthly batch.
      </p>
      <div
        role="region"
        aria-label="Scrollable monthly evaluation table"
        tabIndex={0}
        className="max-w-full overflow-x-auto rounded-lg border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <table className="w-full min-w-max text-sm tabular-nums">
          <caption className="sr-only">Monthly historical evaluation metrics</caption>
          <thead className="bg-muted/50">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Month
              </th>
              {columns.map(([label]) => (
                <th
                  key={label}
                  scope="col"
                  className="max-w-36 px-3 py-2 text-right font-medium"
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((month) => (
              <tr key={month.period} className="border-t">
                <th
                  scope="row"
                  className="px-3 py-2 text-left font-medium whitespace-nowrap"
                >
                  {month.period}
                </th>
                {columns.map(([label, unit, value]) => (
                  <td key={label} className="px-3 py-2 text-right whitespace-nowrap">
                    {displayMonthlyValue(value(month), unit)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Suspense fallback={<LoadingSkeleton label="Loading monthly charts" />}>
        <MonthlyCharts months={months} />
      </Suspense>
    </>
  )
}
