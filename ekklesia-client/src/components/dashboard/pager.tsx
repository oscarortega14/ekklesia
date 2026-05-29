import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useI18n } from '@/lib/i18n'

interface PagerProps {
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  tone?: 'light' | 'dark'
}

/** Prev/next pager for client-side paginated lists. Renders nothing for a single page. */
export function Pager({ page, totalPages, onPageChange, tone = 'light' }: PagerProps) {
  const { t } = useI18n()
  if (totalPages <= 1) return null

  const styles =
    tone === 'dark'
      ? {
          btn: 'border-white/10 text-blue-200/80 hover:bg-white/10 disabled:opacity-40',
          text: 'text-blue-300/60',
        }
      : {
          btn: 'border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40',
          text: 'text-slate-500',
        }

  const btnClass = `inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors disabled:cursor-not-allowed ${styles.btn}`

  return (
    <div className="flex items-center justify-center gap-4 mt-6">
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1}
        className={btnClass}
      >
        <ChevronLeft className="w-4 h-4" />
        {t('common.previous')}
      </button>
      <span className={`text-sm tabular-nums ${styles.text}`}>
        {page} / {totalPages}
      </span>
      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= totalPages}
        className={btnClass}
      >
        {t('common.next')}
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  )
}
