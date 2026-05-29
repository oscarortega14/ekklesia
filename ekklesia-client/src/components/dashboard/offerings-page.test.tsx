import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('@/components/dashboard/sidebar', () => ({ Sidebar: () => null }))
vi.mock('@/components/dashboard/header', () => ({
  Header: ({ title }: { title: string }) => <header>{title}</header>,
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/api/contributions', () => ({
  listChurchServices: vi.fn(),
  createContribution: vi.fn(),
  CONTRIBUTION_TYPES: ['Tithe', 'Offering', 'Donation', 'Firstfruit', 'Covenant'],
}))

import { OfferingsPage } from './offerings-page'
import { listChurchServices, createContribution } from '@/lib/api/contributions'
import { I18nProvider } from '@/lib/i18n'
import { useAuthStore } from '@/lib/auth/store'

const SERVICES = [
  {
    id: 1, service_type: 'Culto Dominical', scheduled_at: '2026-05-10T10:00:00Z',
    status: 'completed', church_id: 2, has_attendance_report: true, has_contributions: false,
  },
]

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider>
        <OfferingsPage role="pastor" />
      </I18nProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ user: { id: 9, role: 'pastor', full_name: 'Juan Lopez' } as never, isLoading: false })
  vi.mocked(listChurchServices).mockResolvedValue(SERVICES as never)
  vi.mocked(createContribution).mockResolvedValue(undefined as never)
})

describe('OfferingsPage', () => {
  it('lists the church services to record offerings against', async () => {
    renderPage()
    expect(await screen.findByText('Culto Dominical')).toBeInTheDocument()
    expect(listChurchServices).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /Registrar ofrenda/ })).toBeInTheDocument()
  })

  it('records an offering for a service through the modal', async () => {
    renderPage()
    await screen.findByText('Culto Dominical')

    await userEvent.click(screen.getByRole('button', { name: /Registrar ofrenda/ }))

    // Modal open: pick type + amount.
    await userEvent.selectOptions(screen.getByLabelText('Tipo de ofrenda'), 'Donation')
    await userEvent.type(screen.getByLabelText('Monto'), '500')

    await userEvent.click(screen.getByRole('button', { name: 'Guardar ofrenda' }))

    await waitFor(() => {
      expect(createContribution).toHaveBeenCalledTimes(1)
    })
    expect(createContribution).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'Donation', service_id: 1, amount: 500 }),
    )
  })

  it('does not submit when the amount is empty', async () => {
    renderPage()
    await screen.findByText('Culto Dominical')
    await userEvent.click(screen.getByRole('button', { name: /Registrar ofrenda/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar ofrenda' }))
    expect(createContribution).not.toHaveBeenCalled()
  })
})
