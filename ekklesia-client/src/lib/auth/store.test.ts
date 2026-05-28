import { describe, it, expect } from 'vitest'
import { rolePath } from './store'

describe('rolePath', () => {
  it('maps each role to its dashboard route', () => {
    expect(rolePath('superadmin')).toBe('/superadmin')
    expect(rolePath('lead_pastor')).toBe('/lead-pastor')
    expect(rolePath('pastor')).toBe('/pastor')
    expect(rolePath('assistant')).toBe('/assistant')
  })

  it('falls back to "/" for unknown roles', () => {
    expect(rolePath('unknown')).toBe('/')
    expect(rolePath('')).toBe('/')
  })
})
