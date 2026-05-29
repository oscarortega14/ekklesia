import { describe, it, expect } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { usePagedList } from './use-paged-list'

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

describe('usePagedList', () => {
  it('slices the first page and computes total pages', () => {
    const { result } = renderHook(() => usePagedList(range(25), 10))
    expect(result.current.totalPages).toBe(3)
    expect(result.current.pageItems).toEqual(range(10))
  })

  it('returns the requested page slice', () => {
    const { result } = renderHook(() => usePagedList(range(25), 10))
    act(() => result.current.setPage(2))
    expect(result.current.pageItems).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
  })

  it('reports a single page for small lists', () => {
    const { result } = renderHook(() => usePagedList(range(4), 10))
    expect(result.current.totalPages).toBe(1)
    expect(result.current.pageItems).toHaveLength(4)
  })

  it('resets to page 1 when the resetKey changes', () => {
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) => usePagedList(range(25), 10, key),
      { initialProps: { key: 'a' } },
    )
    act(() => result.current.setPage(3))
    expect(result.current.page).toBe(3)
    rerender({ key: 'b' })
    expect(result.current.page).toBe(1)
  })

  it('clamps the page when the list shrinks', () => {
    const { result, rerender } = renderHook(
      ({ items }: { items: number[] }) => usePagedList(items, 10),
      { initialProps: { items: range(25) } },
    )
    act(() => result.current.setPage(3))
    rerender({ items: range(5) })
    expect(result.current.totalPages).toBe(1)
    expect(result.current.page).toBe(1)
    expect(result.current.pageItems).toEqual(range(5))
  })
})
