import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { NotificationRow } from '@/lib/api/notifications'

vi.mock('@/lib/api/notifications', () => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn().mockResolvedValue({}),
  markAllNotificationsRead: vi.fn().mockResolvedValue({ unread_count: 0 }),
  deleteNotification: vi.fn().mockResolvedValue(undefined),
}))

import {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
} from '@/lib/api/notifications'
import { useNotificationsStore } from './store'

const notif = (id: number, read = false): NotificationRow =>
  ({ id, read_at: read ? '2026-01-01T00:00:00Z' : null } as NotificationRow)

const store = () => useNotificationsStore.getState()

beforeEach(() => {
  vi.clearAllMocks()
  useNotificationsStore.setState({ items: [], unreadCount: 0, isLoading: false })
})

describe('notifications store', () => {
  it('fetchInitial loads items and unread count from the API', async () => {
    vi.mocked(listNotifications).mockResolvedValue({
      notifications: [notif(1), notif(2, true)],
      unread_count: 1,
      meta: { current_page: 1, total_pages: 1, total_count: 2 },
    } as never)

    await store().fetchInitial()

    expect(listNotifications).toHaveBeenCalledWith({ perPage: 30 })
    expect(store().items).toHaveLength(2)
    expect(store().unreadCount).toBe(1)
    expect(store().isLoading).toBe(false)
  })

  it('fetchInitial clears loading on error', async () => {
    vi.mocked(listNotifications).mockRejectedValue(new Error('boom'))
    await store().fetchInitial()
    expect(store().isLoading).toBe(false)
  })

  it('pushIncoming prepends an unread notification and bumps the count', () => {
    store().pushIncoming(notif(5))
    expect(store().items[0].id).toBe(5)
    expect(store().unreadCount).toBe(1)
  })

  it('pushIncoming does not bump the count for an already-read notification', () => {
    store().pushIncoming(notif(6, true))
    expect(store().unreadCount).toBe(0)
  })

  it('pushIncoming dedupes by id (REST/socket race)', () => {
    store().pushIncoming(notif(7))
    store().pushIncoming(notif(7))
    expect(store().items).toHaveLength(1)
    expect(store().unreadCount).toBe(1)
  })

  it('pushIncoming caps the list at 30 items', () => {
    for (let i = 1; i <= 35; i++) store().pushIncoming(notif(i))
    expect(store().items).toHaveLength(30)
    // newest first
    expect(store().items[0].id).toBe(35)
  })

  it('markRead optimistically marks one and calls the API', async () => {
    useNotificationsStore.setState({ items: [notif(1), notif(2)], unreadCount: 2 })
    await store().markRead(1)
    expect(store().items.find((i) => i.id === 1)?.read_at).toBeTruthy()
    expect(store().unreadCount).toBe(1)
    expect(markNotificationRead).toHaveBeenCalledWith(1)
  })

  it('markRead is a no-op for an already-read notification', async () => {
    useNotificationsStore.setState({ items: [notif(1, true)], unreadCount: 0 })
    await store().markRead(1)
    expect(markNotificationRead).not.toHaveBeenCalled()
    expect(store().unreadCount).toBe(0)
  })

  it('markAllRead marks everything read and zeroes the count', async () => {
    useNotificationsStore.setState({ items: [notif(1), notif(2)], unreadCount: 2 })
    await store().markAllRead()
    expect(store().items.every((i) => i.read_at)).toBe(true)
    expect(store().unreadCount).toBe(0)
    expect(markAllNotificationsRead).toHaveBeenCalledTimes(1)
  })

  it('remove deletes an item and decrements the count when it was unread', async () => {
    useNotificationsStore.setState({ items: [notif(1), notif(2, true)], unreadCount: 1 })
    await store().remove(1)
    expect(store().items.map((i) => i.id)).toEqual([2])
    expect(store().unreadCount).toBe(0)
    expect(deleteNotification).toHaveBeenCalledWith(1)
  })

  it('remove does not change the count when the item was already read', async () => {
    useNotificationsStore.setState({ items: [notif(1, true)], unreadCount: 3 })
    await store().remove(1)
    expect(store().unreadCount).toBe(3)
  })

  it('reset clears the store', () => {
    useNotificationsStore.setState({ items: [notif(1)], unreadCount: 1, isLoading: true })
    store().reset()
    expect(store().items).toEqual([])
    expect(store().unreadCount).toBe(0)
    expect(store().isLoading).toBe(false)
  })
})
