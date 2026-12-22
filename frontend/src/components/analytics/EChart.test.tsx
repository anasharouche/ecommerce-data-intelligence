import { render, screen } from '@testing-library/react'
import type { EChartsCoreOption } from 'echarts/core'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeContext, type ThemeContextValue } from '@/app/theme/theme-context'
import { getMediaQuery } from '@/test/setup'

const mocks = vi.hoisted(() => {
  const chart = {
    setOption: vi.fn(),
    resize: vi.fn(),
    dispose: vi.fn(),
  }
  return {
    chart,
    init: vi.fn(() => chart),
    register: vi.fn(),
  }
})

vi.mock('echarts/core', () => ({
  init: mocks.init,
  use: mocks.register,
}))
vi.mock('echarts/charts', () => ({ BarChart: {}, LineChart: {} }))
vi.mock('echarts/components', () => ({
  AriaComponent: {},
  DatasetComponent: {},
  GridComponent: {},
  LegendComponent: {},
  TimelineComponent: {},
  TooltipComponent: {},
}))
vi.mock('echarts/renderers', () => ({ CanvasRenderer: {} }))

import { EChart } from './EChart'

const theme: ThemeContextValue = {
  preference: 'light',
  resolvedTheme: 'light',
  setPreference: vi.fn(),
}

function renderChart(
  option: EChartsCoreOption = { series: [{ type: 'line', data: [1, 2] }] },
) {
  return render(
    <ThemeContext.Provider value={theme}>
      <EChart
        option={option}
        description="Monthly exact values"
        alternative={
          <table>
            <tbody>
              <tr>
                <td>Jan</td>
                <td>1</td>
              </tr>
            </tbody>
          </table>
        }
      />
    </ThemeContext.Provider>,
  )
}

describe('EChart', () => {
  beforeEach(() => {
    mocks.chart.setOption.mockClear()
    mocks.chart.resize.mockClear()
    mocks.chart.dispose.mockClear()
    mocks.init.mockClear()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 600,
      height: 320,
      top: 0,
      left: 0,
      bottom: 320,
      right: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })
  })

  it('registers only the approved chart modules at module load', async () => {
    vi.resetModules()
    await import('./EChart')
    expect(mocks.register).toHaveBeenCalledWith(expect.any(Array))
  })

  it('registers a canvas chart with accessible description and data alternative', () => {
    const { unmount } = renderChart()
    expect(mocks.init).toHaveBeenCalledWith(expect.any(HTMLDivElement), 'light')
    expect(mocks.chart.setOption).toHaveBeenCalledWith(
      expect.objectContaining({
        animation: true,
        aria: { enabled: true, decal: { show: true } },
        tooltip: { confine: true, renderMode: 'richText' },
      }),
      { notMerge: true },
    )
    expect(screen.getByRole('img')).toHaveAccessibleDescription('Monthly exact values')
    expect(screen.getByText('View chart data')).toBeInTheDocument()
    unmount()
    expect(mocks.chart.dispose).toHaveBeenCalledOnce()
  })

  it('preserves guarded exact tooltips inside responsive base options', () => {
    renderChart({
      baseOption: { tooltip: { trigger: 'axis' }, series: [] },
      media: [{ query: { maxWidth: 480 }, option: { grid: { bottom: 88 } } }],
    })
    expect(mocks.chart.setOption).toHaveBeenCalledWith(
      expect.objectContaining({
        baseOption: expect.objectContaining({
          aria: { enabled: true, decal: { show: true } },
          tooltip: {
            trigger: 'axis',
            confine: true,
            renderMode: 'richText',
          },
        }),
      }),
      { notMerge: true },
    )
  })

  it('does not initialize a chart while its container has no positive dimensions', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 0,
      height: 0,
      top: 0,
      left: 0,
      bottom: 0,
      right: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })
    renderChart()
    expect(mocks.init).not.toHaveBeenCalled()
  })

  it('survives React Strict Mode setup and cleanup without retaining an instance', () => {
    const result = render(
      <StrictMode>
        <ThemeContext.Provider value={theme}>
          <EChart option={{ series: [] }} description="Empty series" />
        </ThemeContext.Provider>
      </StrictMode>,
    )
    expect(mocks.init).toHaveBeenCalledTimes(2)
    result.unmount()
    expect(mocks.chart.dispose).toHaveBeenCalledTimes(2)
  })

  it('updates options without merging stale series and honors reduced motion', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0)
      return 1
    })
    const { rerender } = renderChart()
    const reducedMotion = getMediaQuery('(prefers-reduced-motion: reduce)')
    reducedMotion.dispatch(true)
    expect(mocks.chart.setOption).toHaveBeenLastCalledWith(
      expect.objectContaining({ animation: false }),
      { notMerge: true },
    )

    rerender(
      <ThemeContext.Provider value={theme}>
        <EChart
          option={{
            animation: true,
            aria: { enabled: false },
            tooltip: { renderMode: 'html' },
            series: [{ type: 'line', data: [null, -2, 0] }],
          }}
          description="Null gap and exact zero"
        />
      </ThemeContext.Provider>,
    )
    expect(mocks.chart.setOption).toHaveBeenLastCalledWith(
      expect.objectContaining({
        animation: false,
        aria: { enabled: true, decal: { show: true } },
        tooltip: { confine: true, renderMode: 'richText' },
        series: [{ type: 'line', data: [null, -2, 0] }],
      }),
      { notMerge: true },
    )
  })

  it('recreates the instance when the resolved theme changes', () => {
    const { rerender } = renderChart()
    rerender(
      <ThemeContext.Provider value={{ ...theme, resolvedTheme: 'dark' }}>
        <EChart option={{ series: [] }} description="Dark chart" />
      </ThemeContext.Provider>,
    )
    expect(mocks.chart.dispose).toHaveBeenCalledOnce()
    expect(mocks.init).toHaveBeenLastCalledWith(expect.any(HTMLDivElement), 'dark')
  })

  it('observes container resizing and disconnects during cleanup', () => {
    const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
    const disconnect = vi.spyOn(ResizeObserver.prototype, 'disconnect')
    const { unmount } = renderChart()
    expect(observe).toHaveBeenCalledWith(expect.any(HTMLDivElement))
    expect(mocks.chart.resize).toHaveBeenCalled()
    unmount()
    expect(disconnect).toHaveBeenCalledOnce()
  })
})
