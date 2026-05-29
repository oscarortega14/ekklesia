import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { Pager } from './pager'
import { I18nProvider } from '@/lib/i18n'

const wrap = (ui: ReactNode) => render(<I18nProvider>{ui}</I18nProvider>)

describe('Pager', () => {
  it('renders nothing for a single page', () => {
    const { container } = wrap(<Pager page={1} totalPages={1} onPageChange={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the current page and total', () => {
    wrap(<Pager page={2} totalPages={5} onPageChange={() => {}} />)
    expect(screen.getByText('2 / 5')).toBeInTheDocument()
  })

  it('disables prev on the first page and next on the last', () => {
    const { rerender } = wrap(<Pager page={1} totalPages={3} onPageChange={() => {}} />)
    expect(screen.getByRole('button', { name: /Anterior/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Siguiente/ })).toBeEnabled()

    rerender(<I18nProvider><Pager page={3} totalPages={3} onPageChange={() => {}} /></I18nProvider>)
    expect(screen.getByRole('button', { name: /Siguiente/ })).toBeDisabled()
  })

  it('calls onPageChange when navigating', async () => {
    const onPageChange = vi.fn()
    wrap(<Pager page={2} totalPages={3} onPageChange={onPageChange} />)
    await userEvent.click(screen.getByRole('button', { name: /Siguiente/ }))
    expect(onPageChange).toHaveBeenCalledWith(3)
    await userEvent.click(screen.getByRole('button', { name: /Anterior/ }))
    expect(onPageChange).toHaveBeenCalledWith(1)
  })
})
