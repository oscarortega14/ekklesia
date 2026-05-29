import { useEffect, useState } from 'react'

export interface PagedList<T> {
  page: number
  setPage: (page: number) => void
  totalPages: number
  pageItems: T[]
}

/**
 * Client-side pagination over an already-fetched (and optionally filtered)
 * list. Resets to page 1 whenever `resetKey` changes (e.g. the search query),
 * and clamps the current page if the list shrinks.
 */
export function usePagedList<T>(items: T[], perPage: number, resetKey?: unknown): PagedList<T> {
  const [page, setPage] = useState(1)

  useEffect(() => {
    setPage(1)
  }, [resetKey])

  const totalPages = Math.max(1, Math.ceil(items.length / perPage))
  const safePage = Math.min(page, totalPages)
  const start = (safePage - 1) * perPage
  const pageItems = items.slice(start, start + perPage)

  return { page: safePage, setPage, totalPages, pageItems }
}
