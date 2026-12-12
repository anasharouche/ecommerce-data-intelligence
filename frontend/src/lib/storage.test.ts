import { vi } from 'vitest'

import { readLocalPreference, writeLocalPreference } from '@/lib/storage'

describe('local preference storage', () => {
  it('returns null when browser storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage unavailable')
    })
    expect(readLocalPreference('preference')).toBeNull()
  })

  it('does not leak storage failures to the interface', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage unavailable')
    })
    expect(() => writeLocalPreference('preference', 'value')).not.toThrow()
  })
})
