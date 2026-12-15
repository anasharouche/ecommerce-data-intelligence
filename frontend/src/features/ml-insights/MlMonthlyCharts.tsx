import type { EChartsCoreOption } from 'echarts/core'

import { EChart } from '@/components/analytics/EChart'
import { formatMonthLabel } from '@/lib/format'

import { displayMonthlyValue, type MonthlyEvaluation } from './monthly-values'

function MonthlyChart({
  title,
  description,
  months,
  values,
  unit,
  testId,
}: {
  title: string
  description: string
  months: readonly MonthlyEvaluation[]
  values: readonly (number | null | undefined)[]
  unit: 'percent' | 'lift'
  testId: string
}) {
  const axisUnit = unit === 'percent' ? '%' : '×'
  const monthLabels = months.map(({ period }) => formatMonthLabel(period))
  const option: EChartsCoreOption = {
    grid: { left: 42, right: 12, top: 36, bottom: 36 },
    xAxis: {
      type: 'category',
      data: monthLabels,
      axisLabel: {
        hideOverlap: true,
        interval: 0,
        formatter: (month: string) => month.split(' ')[0],
      },
    },
    yAxis: {
      type: 'value',
      name: axisUnit,
      min: 0,
      axisLabel: {
        formatter:
          unit === 'percent'
            ? (value: number) => displayMonthlyValue(value, 'percent').slice(0, -1)
            : '{value}',
      },
    },
    tooltip: {
      trigger: 'axis',
      formatter: (points: { dataIndex: number }[]) => {
        const index = points[0]?.dataIndex
        if (index === undefined) return ''
        return `${monthLabels[index]}\n${title}: ${displayMonthlyValue(values[index], unit)}`
      },
    },
    series: [
      {
        name: title,
        type: 'bar',
        data: values.map((value) => value ?? null),
        barMaxWidth: 44,
      },
    ],
  }

  return (
    <section className="min-w-0 rounded-lg border p-3">
      <h3 className="font-medium">{title}</h3>
      <EChart
        option={option}
        description={description}
        testId={testId}
        alternative={
          <dl className="space-y-1">
            {months.map(({ period }, index) => (
              <div key={period} className="flex flex-wrap justify-between gap-x-3">
                <dt>{monthLabels[index]}</dt>
                <dd>{displayMonthlyValue(values[index], unit)}</dd>
              </div>
            ))}
          </dl>
        }
      />
    </section>
  )
}

export default function MlMonthlyCharts({
  months,
}: {
  months: readonly MonthlyEvaluation[]
}) {
  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-2">
      <MonthlyChart
        title="Monthly delay prevalence"
        description="Historical share of evaluated orders that were delayed, in percent."
        months={months}
        values={months.map((month) => month.prevalence)}
        unit="percent"
        testId="ml-monthly-prevalence"
      />
      <MonthlyChart
        title="Monthly retrospective Top 10% lift"
        description="Historical precision relative to that month’s delay prevalence, as a multiple. A lift of 1× means equal rates."
        months={months}
        values={months.map((month) => month.top_10_percent.lift)}
        unit="lift"
        testId="ml-monthly-lift"
      />
    </div>
  )
}
