import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('foundation stylesheet', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')

  it('includes reduced-motion safeguards', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
    expect(css).toContain('transition-duration: 0.01ms')
  })

  it('keeps the approved canvas and focus tokens', () => {
    expect(css).toContain('--background: #f8fafc')
    expect(css).toContain('--background: #0b1120')
    expect(css).toContain('outline: 2px solid var(--ring)')
    expect(css).toContain('#main-content:focus-visible')
  })

  it('keeps the approved dark warning surface and responsive boundaries', () => {
    expect(css).toContain('--warning: #451a03')
    expect(css).toContain('@media (min-width: 48.0625rem)')
    expect(css).toContain('@media (max-width: 48rem)')
  })
})
