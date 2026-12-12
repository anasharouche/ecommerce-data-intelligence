import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { ThemeProvider } from '@/app/theme/ThemeProvider'
import { THEME_STORAGE_KEY, useTheme } from '@/app/theme/theme-context'
import { getMediaQuery } from '@/test/setup'

function ThemeProbe() {
  const { preference, resolvedTheme, setPreference } = useTheme()
  return (
    <div>
      <output>{`${preference}:${resolvedTheme}`}</output>
      <button type="button" onClick={() => setPreference('light')}>
        Light
      </button>
      <button type="button" onClick={() => setPreference('dark')}>
        Dark
      </button>
      <button type="button" onClick={() => setPreference('system')}>
        System
      </button>
    </div>
  )
}

describe('ThemeProvider', () => {
  it('defaults to the system preference', () => {
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    )
    expect(screen.getByText('system:light')).toBeInTheDocument()
  })

  it('persists explicit light and dark preferences', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Dark' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

    await user.click(screen.getByRole('button', { name: 'Light' }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
  })

  it('recovers from an invalid stored preference', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'invalid')
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    )
    expect(screen.getByText('system:light')).toBeInTheDocument()
  })

  it('reacts to system theme changes in system mode', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'System' }))

    act(() => getMediaQuery('(prefers-color-scheme: dark)').dispatch(true))
    expect(screen.getByText('system:dark')).toBeInTheDocument()
    expect(document.documentElement).toHaveClass('dark')

    act(() => getMediaQuery('(prefers-color-scheme: dark)').dispatch(false))
    expect(screen.getByText('system:light')).toBeInTheDocument()
  })
})
