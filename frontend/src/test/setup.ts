import '@testing-library/jest-dom/vitest'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { server } from '@/test/server'

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

class ResizeObserverMock implements ResizeObserver {
  public observe(): void {}
  public unobserve(): void {}
  public disconnect(): void {}
}

Object.defineProperty(globalThis, 'ResizeObserver', {
  writable: true,
  value: ResizeObserverMock,
})

afterEach(() => {
  server.resetHandlers()
  cleanup()
  window.localStorage.clear()
  document.documentElement.className = ''
  document.documentElement.removeAttribute('style')
  vi.restoreAllMocks()
})

class MatchMediaMock {
  public matches = false
  public readonly media: string
  public onchange:
    ((this: MediaQueryList, event: MediaQueryListEvent) => unknown) | null = null
  private listeners = new Set<(event: MediaQueryListEvent) => void>()

  public constructor(media: string) {
    this.media = media
  }

  public addEventListener(
    _type: 'change',
    listener: (event: MediaQueryListEvent) => void,
  ): void {
    this.listeners.add(listener)
  }

  public removeEventListener(
    _type: 'change',
    listener: (event: MediaQueryListEvent) => void,
  ): void {
    this.listeners.delete(listener)
  }

  public dispatchEvent(event: Event): boolean {
    this.listeners.forEach((listener) => listener(event as MediaQueryListEvent))
    return true
  }

  public addListener(listener: (event: MediaQueryListEvent) => void): void {
    this.listeners.add(listener)
  }

  public removeListener(listener: (event: MediaQueryListEvent) => void): void {
    this.listeners.delete(listener)
  }

  public dispatch(matches: boolean): void {
    this.matches = matches
    const event = { matches, media: this.media } as MediaQueryListEvent
    this.listeners.forEach((listener) => listener(event))
    this.onchange?.call(this as unknown as MediaQueryList, event)
  }
}

const mediaQueries = new Map<string, MatchMediaMock>()

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => {
    const existing = mediaQueries.get(query)
    if (existing) return existing
    const created = new MatchMediaMock(query)
    mediaQueries.set(query, created)
    return created as unknown as MediaQueryList
  },
})

export function getMediaQuery(query: string): MatchMediaMock {
  return window.matchMedia(query) as MatchMediaMock
}
