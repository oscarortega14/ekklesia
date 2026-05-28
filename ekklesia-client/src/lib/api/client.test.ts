import { describe, it, expect, beforeEach, vi } from 'vitest'
import apiClient, { setAccessToken, setAuthCallbacks } from './client'

/* eslint-disable @typescript-eslint/no-explicit-any */

// We exercise the REAL axios singleton (not a mock) by swapping its adapter,
// so the request/response interceptors — including the 401→refresh→retry
// logic — actually run.

const authHeader = (config: any): string => String(config.headers?.Authorization ?? '')

const ok = (config: any) => ({
  data: { ok: true },
  status: 200,
  statusText: 'OK',
  headers: {},
  config,
})

const httpError = (config: any, status: number) =>
  Promise.reject({ config, response: { status, data: {} }, isAxiosError: true, message: `HTTP ${status}` })

let onRefreshToken: ReturnType<typeof vi.fn>
let onLogout: ReturnType<typeof vi.fn>

beforeEach(() => {
  setAccessToken('old-token')
  // Default: a successful refresh that rotates the in-memory token.
  onRefreshToken = vi.fn(async () => {
    setAccessToken('new-token')
    return 'new-token'
  })
  onLogout = vi.fn()
  setAuthCallbacks({ onRefreshToken, onLogout })
})

describe('apiClient auth interceptors', () => {
  it('injects the Bearer token on outgoing requests', async () => {
    let seen = ''
    apiClient.defaults.adapter = async (config: any) => {
      seen = authHeader(config)
      return ok(config)
    }
    await apiClient.get('/x')
    expect(seen).toBe('Bearer old-token')
  })

  it('on 401 it refreshes once and retries with the new token', async () => {
    apiClient.defaults.adapter = async (config: any) =>
      authHeader(config).includes('new-token') ? ok(config) : httpError(config, 401)

    const res = await apiClient.get('/protected')
    expect(res.data).toEqual({ ok: true })
    expect(onRefreshToken).toHaveBeenCalledTimes(1)
    expect(onLogout).not.toHaveBeenCalled()
  })

  it('logs out and rejects when the refresh yields no token', async () => {
    onRefreshToken.mockImplementation(async () => null)
    apiClient.defaults.adapter = async (config: any) => httpError(config, 401)

    await expect(apiClient.get('/protected')).rejects.toMatchObject({ response: { status: 401 } })
    expect(onRefreshToken).toHaveBeenCalledTimes(1)
    expect(onLogout).toHaveBeenCalledTimes(1)
  })

  it('queues concurrent 401s and refreshes only once', async () => {
    let calls = 0
    apiClient.defaults.adapter = async (config: any) => {
      calls++
      return authHeader(config).includes('new-token') ? ok(config) : httpError(config, 401)
    }

    const [a, b] = await Promise.all([apiClient.get('/a'), apiClient.get('/b')])
    expect(a.data).toEqual({ ok: true })
    expect(b.data).toEqual({ ok: true })
    expect(onRefreshToken).toHaveBeenCalledTimes(1)
    // 2 initial 401s + 2 retries
    expect(calls).toBe(4)
  })

  it('passes non-401 errors through without attempting a refresh', async () => {
    apiClient.defaults.adapter = async (config: any) => httpError(config, 500)

    await expect(apiClient.get('/boom')).rejects.toMatchObject({ response: { status: 500 } })
    expect(onRefreshToken).not.toHaveBeenCalled()
    expect(onLogout).not.toHaveBeenCalled()
  })

  it('does not loop: a retried request that still 401s rejects after one refresh', async () => {
    apiClient.defaults.adapter = async (config: any) => httpError(config, 401)

    await expect(apiClient.get('/protected')).rejects.toMatchObject({ response: { status: 401 } })
    expect(onRefreshToken).toHaveBeenCalledTimes(1)
    expect(onLogout).not.toHaveBeenCalled()
  })
})
