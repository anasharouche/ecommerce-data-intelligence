import { BarChart, LineChart } from 'echarts/charts'
import {
  AriaComponent,
  DatasetComponent,
  GridComponent,
  LegendComponent,
  TimelineComponent,
  TooltipComponent,
} from 'echarts/components'
import {
  init,
  use as registerEChartsModules,
  type ECharts,
  type EChartsCoreOption,
} from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useId, useRef } from 'react'

import { useTheme } from '@/app/theme/theme-context'

registerEChartsModules([
  LineChart,
  BarChart,
  AriaComponent,
  DatasetComponent,
  GridComponent,
  LegendComponent,
  TimelineComponent,
  TooltipComponent,
  CanvasRenderer,
])

interface EChartProps {
  option: EChartsCoreOption
  description: string
  alternative?: React.ReactNode
  className?: string
  testId?: string
}

function isOptionRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function guardedOption(
  option: EChartsCoreOption,
  reducedMotion: boolean,
): EChartsCoreOption {
  const input = option as Record<string, unknown>
  const aria = isOptionRecord(input.aria) ? input.aria : {}
  const decal = isOptionRecord(aria.decal) ? aria.decal : {}
  const tooltip = isOptionRecord(input.tooltip) ? input.tooltip : {}
  const baseOption = isOptionRecord(input.baseOption) ? input.baseOption : null
  const baseTooltip = isOptionRecord(baseOption?.tooltip) ? baseOption.tooltip : {}
  const baseAria = isOptionRecord(baseOption?.aria) ? baseOption.aria : {}
  const baseDecal = isOptionRecord(baseAria.decal) ? baseAria.decal : {}

  return {
    ...input,
    animation: !reducedMotion,
    aria: { ...aria, enabled: true, decal: { ...decal, show: true } },
    tooltip: { ...tooltip, confine: true, renderMode: 'richText' },
    ...(baseOption
      ? {
          baseOption: {
            ...baseOption,
            aria: {
              ...baseAria,
              enabled: true,
              decal: { ...baseDecal, show: true },
            },
            tooltip: { ...baseTooltip, confine: true, renderMode: 'richText' },
          },
        }
      : {}),
  } as EChartsCoreOption
}

export function EChart({
  option,
  description,
  alternative,
  className,
  testId,
}: EChartProps) {
  const { resolvedTheme } = useTheme()
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<ECharts | null>(null)
  const descriptionId = useId()
  const latestOption = useRef(option)

  useEffect(() => {
    latestOption.current = option
  }, [option])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let observer: ResizeObserver | null = null
    let disposed = false
    let frame: number | null = null

    const render = () => {
      if (disposed) return
      const { width, height } = container.getBoundingClientRect()
      if (width <= 0 || height <= 0) return

      if (!chartRef.current) {
        chartRef.current = init(container, resolvedTheme)
      }
      chartRef.current.setOption(guardedOption(latestOption.current, media.matches), {
        notMerge: true,
      })
      chartRef.current.resize()
    }

    const scheduleRender = () => {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = null
        render()
      })
    }

    observer = new ResizeObserver(scheduleRender)
    observer.observe(container)
    media.addEventListener('change', scheduleRender)
    render()

    return () => {
      disposed = true
      if (frame !== null) cancelAnimationFrame(frame)
      observer?.disconnect()
      media.removeEventListener('change', scheduleRender)
      chartRef.current?.dispose()
      chartRef.current = null
    }
  }, [resolvedTheme])

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    chart.setOption(guardedOption(option, reducedMotion), { notMerge: true })
  }, [option])

  return (
    <figure className={className} data-testid={testId}>
      <div
        ref={containerRef}
        className="h-72 min-h-72 w-full md:h-80"
        role="img"
        aria-describedby={descriptionId}
      />
      <figcaption id={descriptionId} className="mt-2 text-sm text-muted-foreground">
        {description}
      </figcaption>
      {alternative ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium">View chart data</summary>
          <div className="mt-2">{alternative}</div>
        </details>
      ) : null}
    </figure>
  )
}
