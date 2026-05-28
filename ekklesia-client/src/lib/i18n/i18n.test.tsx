import { describe, it, expect, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nProvider, useI18n, useRoleLabel } from './index'

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider>{children}</I18nProvider>
}

afterEach(() => {
  localStorage.clear()
})

describe('useI18n', () => {
  it('translates a known key in the default locale (es)', () => {
    const { result } = renderHook(() => useI18n(), { wrapper })
    expect(result.current.t('common.save')).toBe('Guardar')
  })

  it('returns the key itself when it is missing', () => {
    const { result } = renderHook(() => useI18n(), { wrapper })
    expect(result.current.t('does.not.exist')).toBe('does.not.exist')
  })
})

describe('useRoleLabel', () => {
  it('translates known roles', () => {
    const { result } = renderHook(() => useRoleLabel(), { wrapper })
    expect(result.current('lead_pastor')).toBe('Pastor Principal')
    expect(result.current('superadmin')).toBe('Super Administrador')
  })

  it('returns an empty string for unknown or empty roles', () => {
    const { result } = renderHook(() => useRoleLabel(), { wrapper })
    expect(result.current(undefined)).toBe('')
    expect(result.current('nope')).toBe('')
  })
})
