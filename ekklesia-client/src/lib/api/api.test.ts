import { describe, it, expect, beforeEach, vi } from 'vitest'

// Mock the axios singleton so no real HTTP / env is involved. The api modules
// import `./client` which resolves to the same file as `@/lib/api/client`.
vi.mock('@/lib/api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  setAccessToken: vi.fn(),
  setAuthCallbacks: vi.fn(),
}))

import apiClient from '@/lib/api/client'
import { listUsers, createUser, updateUser, deleteUser, updateProfile } from './users'
import { listChurches, createChurch, updateChurch, deleteChurch } from './churches'
import { listMinistries, createMinistry, deleteMinistry } from './ministries'
import { getSuperadminStats, getAttendanceTimeline, getContributionsBreakdown } from './stats'
import {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
} from './notifications'
import {
  getServicesOverview,
  createServiceRequest,
  approveServiceRequest,
  rejectServiceRequest,
  createService,
} from './services'
import { getAttendanceSubmission, submitAttendance } from './attendance'
import { changePassword } from './auth'
import { getAttendanceReport, getContributionsReport } from './reports'

const get = vi.mocked(apiClient.get)
const post = vi.mocked(apiClient.post)
const patch = vi.mocked(apiClient.patch)
const put = vi.mocked(apiClient.put)
const del = vi.mocked(apiClient.delete)

// Helper: make a method resolve with the given response body.
const resolve = (data: unknown) => ({ data } as never)

beforeEach(() => {
  vi.clearAllMocks()
})

describe('users api', () => {
  it('listUsers hits the endpoint with pagination and unwraps users', async () => {
    get.mockResolvedValue(resolve({ users: [{ id: 1 }] }))
    const result = await listUsers({ page: 2, perPage: 50 })
    expect(get).toHaveBeenCalledWith('/api/v1/users', { params: { page: 2, per_page: 50 } })
    expect(result).toEqual([{ id: 1 }])
  })

  it('createUser wraps the payload under `user` and returns the created user', async () => {
    post.mockResolvedValue(resolve({ user: { id: 9, role: 'pastor' } }))
    const payload = { email: 'p@x.com', password: 'secret123', first_name: 'P', last_name: 'X', role: 'pastor' as const }
    const result = await createUser(payload)
    expect(post).toHaveBeenCalledWith('/api/v1/users', { user: payload })
    expect(result).toEqual({ id: 9, role: 'pastor' })
  })

  it('updateUser patches by id and unwraps user', async () => {
    patch.mockResolvedValue(resolve({ user: { id: 5, first_name: 'New' } }))
    const result = await updateUser(5, { first_name: 'New' })
    expect(patch).toHaveBeenCalledWith('/api/v1/users/5', { user: { first_name: 'New' } })
    expect(result).toEqual({ id: 5, first_name: 'New' })
  })

  it('updateProfile patches by id with the profile payload', async () => {
    patch.mockResolvedValue(resolve({ user: { id: 7, locale: 'en' } }))
    const result = await updateProfile(7, { locale: 'en' })
    expect(patch).toHaveBeenCalledWith('/api/v1/users/7', { user: { locale: 'en' } })
    expect(result).toEqual({ id: 7, locale: 'en' })
  })

  it('deleteUser deletes by id', async () => {
    del.mockResolvedValue(resolve({}))
    await deleteUser(3)
    expect(del).toHaveBeenCalledWith('/api/v1/users/3')
  })
})

describe('churches api', () => {
  it('listChurches unwraps churches', async () => {
    get.mockResolvedValue(resolve({ churches: [{ id: 1, name: 'C' }] }))
    const result = await listChurches({ perPage: 100 })
    expect(get).toHaveBeenCalledWith('/api/v1/churches', { params: { page: undefined, per_page: 100 } })
    expect(result).toEqual([{ id: 1, name: 'C' }])
  })

  it('createChurch wraps payload under `church`', async () => {
    post.mockResolvedValue(resolve({}))
    await createChurch({ name: 'New', status: 'active' })
    expect(post).toHaveBeenCalledWith('/api/v1/churches', { church: { name: 'New', status: 'active' } })
  })

  it('updateChurch uses PUT with wrapped payload', async () => {
    put.mockResolvedValue(resolve({}))
    await updateChurch(4, { name: 'Renamed' })
    expect(put).toHaveBeenCalledWith('/api/v1/churches/4', { church: { name: 'Renamed' } })
  })

  it('deleteChurch deletes by id', async () => {
    del.mockResolvedValue(resolve({}))
    await deleteChurch(8)
    expect(del).toHaveBeenCalledWith('/api/v1/churches/8')
  })
})

describe('ministries api', () => {
  it('listMinistries requests per_page 100 and unwraps ministries', async () => {
    get.mockResolvedValue(resolve({ ministries: [{ id: 1, name: 'M', slug: 'm' }] }))
    const result = await listMinistries()
    expect(get).toHaveBeenCalledWith('/api/v1/ministries', { params: { per_page: 100 } })
    expect(result).toEqual([{ id: 1, name: 'M', slug: 'm' }])
  })

  it('createMinistry posts the payload and returns the full result', async () => {
    const body = { ministry: { name: 'M' }, lead_pastor: { email: 'l@x.com', password: 'p', first_name: 'L', last_name: 'P' } }
    post.mockResolvedValue(resolve({ ministry: { id: 1 }, lead_pastor: { id: 2 } }))
    const result = await createMinistry(body)
    expect(post).toHaveBeenCalledWith('/api/v1/ministries', body)
    expect(result).toEqual({ ministry: { id: 1 }, lead_pastor: { id: 2 } })
  })

  it('deleteMinistry deletes by id', async () => {
    del.mockResolvedValue(resolve({}))
    await deleteMinistry(2)
    expect(del).toHaveBeenCalledWith('/api/v1/ministries/2')
  })
})

describe('stats api', () => {
  it('getSuperadminStats returns the raw data', async () => {
    get.mockResolvedValue(resolve({ total_churches: 4 }))
    const result = await getSuperadminStats()
    expect(get).toHaveBeenCalledWith('/api/v1/stats')
    expect(result).toEqual({ total_churches: 4 })
  })

  it('getAttendanceTimeline unwraps timeline', async () => {
    get.mockResolvedValue(resolve({ timeline: [{ label: 'Ene', total: 10 }] }))
    const result = await getAttendanceTimeline()
    expect(result).toEqual([{ label: 'Ene', total: 10 }])
  })

  it('getContributionsBreakdown unwraps breakdown', async () => {
    get.mockResolvedValue(resolve({ breakdown: [{ type: 'Tithe', amount: 100 }] }))
    const result = await getContributionsBreakdown()
    expect(result).toEqual([{ type: 'Tithe', amount: 100 }])
  })
})

describe('notifications api', () => {
  it('listNotifications maps params (unread -> "true") and returns data', async () => {
    get.mockResolvedValue(resolve({ notifications: [], meta: { current_page: 1, total_pages: 1, total_count: 0 } }))
    await listNotifications({ page: 2, perPage: 50, unread: true, kind: 'church_created' })
    expect(get).toHaveBeenCalledWith('/api/v1/notifications', {
      params: { page: 2, per_page: 50, unread: 'true', kind: 'church_created' },
    })
  })

  it('listNotifications leaves unread undefined when not requested', async () => {
    get.mockResolvedValue(resolve({ notifications: [], meta: { current_page: 1, total_pages: 1, total_count: 0 } }))
    await listNotifications({})
    expect(get).toHaveBeenCalledWith('/api/v1/notifications', {
      params: { page: undefined, per_page: undefined, unread: undefined, kind: undefined },
    })
  })

  it('markNotificationRead patches the read endpoint and unwraps notification', async () => {
    patch.mockResolvedValue(resolve({ notification: { id: 3, read_at: 'now' } }))
    const result = await markNotificationRead(3)
    expect(patch).toHaveBeenCalledWith('/api/v1/notifications/3/read')
    expect(result).toEqual({ id: 3, read_at: 'now' })
  })

  it('markAllNotificationsRead posts read_all', async () => {
    post.mockResolvedValue(resolve({ unread_count: 0 }))
    const result = await markAllNotificationsRead()
    expect(post).toHaveBeenCalledWith('/api/v1/notifications/read_all')
    expect(result).toEqual({ unread_count: 0 })
  })

  it('deleteNotification deletes by id', async () => {
    del.mockResolvedValue(resolve({}))
    await deleteNotification(5)
    expect(del).toHaveBeenCalledWith('/api/v1/notifications/5')
  })
})

describe('services api', () => {
  it('getServicesOverview returns data', async () => {
    get.mockResolvedValue(resolve({ pending_requests: [] }))
    const result = await getServicesOverview()
    expect(get).toHaveBeenCalledWith('/api/v1/services_overview')
    expect(result).toEqual({ pending_requests: [] })
  })

  it('createServiceRequest wraps payload under `service_request`', async () => {
    post.mockResolvedValue(resolve({}))
    const payload = { service_type: 'Vigilia', requested_for: '2026-06-01T20:00' }
    await createServiceRequest(payload)
    expect(post).toHaveBeenCalledWith('/api/v1/service_requests', { service_request: payload })
  })

  it('approve/reject patch the right endpoints', async () => {
    patch.mockResolvedValue(resolve({}))
    await approveServiceRequest(7)
    expect(patch).toHaveBeenCalledWith('/api/v1/service_requests/7/approve')
    await rejectServiceRequest(8)
    expect(patch).toHaveBeenCalledWith('/api/v1/service_requests/8/reject')
  })

  it('createService wraps payload under `service`', async () => {
    post.mockResolvedValue(resolve({}))
    const payload = { church_id: 1, service_type: 'Culto', scheduled_at: '2026-06-01T10:00' }
    await createService(payload)
    expect(post).toHaveBeenCalledWith('/api/v1/services', { service: payload })
  })
})

describe('attendance api', () => {
  it('getAttendanceSubmission returns data', async () => {
    get.mockResolvedValue(resolve({ pending_services: [], recent_reports: [] }))
    const result = await getAttendanceSubmission()
    expect(get).toHaveBeenCalledWith('/api/v1/attendance_submission')
    expect(result).toEqual({ pending_services: [], recent_reports: [] })
  })

  it('submitAttendance wraps payload under `attendance_report`', async () => {
    post.mockResolvedValue(resolve({}))
    const payload = { service_id: 1, adults: 10, youth: 5, children: 3 }
    await submitAttendance(payload)
    expect(post).toHaveBeenCalledWith('/api/v1/attendance_reports', { attendance_report: payload })
  })
})

describe('auth api', () => {
  it('changePassword maps the payload to Rodauth field names', async () => {
    post.mockResolvedValue(resolve({ access_token: 'a', refresh_token: 'r' }))
    const result = await changePassword({ current_password: 'old1', new_password: 'new12345' })
    expect(post).toHaveBeenCalledWith('/api/v1/auth/change-password', {
      password: 'old1',
      'new-password': 'new12345',
      'password-confirm': 'new12345',
    })
    expect(result).toEqual({ access_token: 'a', refresh_token: 'r' })
  })
})

describe('reports api', () => {
  it('getAttendanceReport maps type -> service_type and includes church_id', async () => {
    get.mockResolvedValue(resolve({ rows: [], summary: {} }))
    await getAttendanceReport({ period: 'this_month', church_id: 2, type: 'Culto' })
    expect(get).toHaveBeenCalledWith('/api/v1/reports/attendance', {
      params: { period: 'this_month', church_id: 2, service_type: 'Culto' },
    })
  })

  it('getContributionsReport maps type -> contribution_type and omits empty filters', async () => {
    get.mockResolvedValue(resolve({ rows: [], summary: {} }))
    await getContributionsReport({ period: 'this_year' })
    expect(get).toHaveBeenCalledWith('/api/v1/reports/contributions', {
      params: { period: 'this_year' },
    })
  })
})
