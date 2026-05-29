import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@rails/actioncable', () => ({
  createConsumer: vi.fn((url: string) => ({
    url,
    disconnect: vi.fn(),
    subscriptions: { create: vi.fn() },
  })),
}))

import { createConsumer } from '@rails/actioncable'
import { getConsumer } from './cable'

const mockCreate = vi.mocked(createConsumer)

beforeEach(() => {
  // Reset the module-level singleton, then clear call history.
  getConsumer(null)
  mockCreate.mockClear()
})

describe('getConsumer', () => {
  it('returns null and creates nothing without a token', () => {
    expect(getConsumer(null)).toBeNull()
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('creates a consumer with the token in the cable URL', () => {
    const consumer = getConsumer('tok-1')
    expect(consumer).not.toBeNull()
    expect(mockCreate).toHaveBeenCalledTimes(1)
    expect(mockCreate).toHaveBeenCalledWith(expect.stringContaining('token=tok-1'))
  })

  it('reuses the same consumer for the same token', () => {
    const a = getConsumer('tok-1')
    const b = getConsumer('tok-1')
    expect(a).toBe(b)
    expect(mockCreate).toHaveBeenCalledTimes(1)
  })

  it('disconnects and recreates when the token changes', () => {
    const first = getConsumer('tok-1') as unknown as { disconnect: ReturnType<typeof vi.fn> }
    const second = getConsumer('tok-2')
    expect(first.disconnect).toHaveBeenCalledTimes(1)
    expect(second).not.toBe(first)
    expect(mockCreate).toHaveBeenCalledTimes(2)
  })

  it('disconnects and clears when the token is removed (logout)', () => {
    const c = getConsumer('tok-1') as unknown as { disconnect: ReturnType<typeof vi.fn> }
    expect(getConsumer(null)).toBeNull()
    expect(c.disconnect).toHaveBeenCalledTimes(1)
  })
})
