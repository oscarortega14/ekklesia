import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('@/components/dashboard/sidebar', () => ({ Sidebar: () => null }))
vi.mock('@/components/dashboard/header', () => ({
  Header: ({ title }: { title: string }) => <header>{title}</header>,
}))

vi.mock('@/lib/api/churches', () => ({
  listChurches: vi.fn(),
  createChurch: vi.fn(),
  updateChurch: vi.fn(),
  deleteChurch: vi.fn(),
}))
vi.mock('@/lib/api/ministries', () => ({ listMinistries: vi.fn() }))

import { Route } from './churches'
import { listChurches, createChurch, deleteChurch } from '@/lib/api/churches'
import { listMinistries } from '@/lib/api/ministries'
import { I18nProvider } from '@/lib/i18n'
import { useAuthStore } from '@/lib/auth/store'

const ChurchesPage = Route.options.component as () => ReactNode

const CHURCHES = [
  {
    id: 1, name: 'Iglesia Central', address: 'Calle 1', city: 'CDMX', email: 'c@x.com', phone: '555',
    status: 'active' as const, ministry_id: 1, lead_pastor_name: 'Pedro Lider', users_count: 5,
  },
  {
    id: 2, name: 'Iglesia Norte', address: null, city: 'Monterrey', email: null, phone: null,
    status: 'pending' as const, ministry_id: 1, lead_pastor_name: null, users_count: 0,
  },
]

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider>
        <ChurchesPage />
      </I18nProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({
    user: { id: 9, role: 'superadmin', full_name: 'Super Admin' } as never,
    isLoading: false,
  })
  vi.mocked(listChurches).mockResolvedValue(CHURCHES as never)
  vi.mocked(listMinistries).mockResolvedValue([{ id: 1, name: 'Min A', slug: 'min-a' } as never])
  vi.mocked(createChurch).mockResolvedValue(undefined as never)
  vi.mocked(deleteChurch).mockResolvedValue(undefined as never)
})

describe('SuperAdmin Churches page', () => {
  it('renders churches fetched from the API', async () => {
    renderPage()
    expect(await screen.findByText('Iglesia Central')).toBeInTheDocument()
    expect(screen.getByText('Iglesia Norte')).toBeInTheDocument()
    expect(listChurches).toHaveBeenCalledWith({ perPage: 100 })
  })

  it('filters churches by the search query', async () => {
    renderPage()
    await screen.findByText('Iglesia Central')

    await userEvent.type(
      screen.getByPlaceholderText('Buscar iglesias por nombre, pastor o ciudad...'),
      'norte',
    )

    await waitFor(() => {
      expect(screen.queryByText('Iglesia Central')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Iglesia Norte')).toBeInTheDocument()
  })

  it('creates a church through the modal with the form payload', async () => {
    renderPage()
    await screen.findByText('Iglesia Central')

    await userEvent.click(screen.getByRole('button', { name: 'Nueva Iglesia' }))
    expect(await screen.findByText('Registra una nueva iglesia en el sistema')).toBeInTheDocument()

    await userEvent.type(screen.getByPlaceholderText('Ej: Iglesia Central'), 'Iglesia Sur')
    await userEvent.selectOptions(screen.getByLabelText('Ministerio', { exact: false }), '1')

    await userEvent.click(screen.getByRole('button', { name: 'Crear Iglesia' }))

    await waitFor(() => {
      expect(createChurch).toHaveBeenCalledTimes(1)
    })
    expect(vi.mocked(createChurch).mock.calls[0][0]).toEqual(
      expect.objectContaining({ name: 'Iglesia Sur', ministry_id: 1, status: 'active' }),
    )
  })

  it('deletes a church after confirming in the dialog', async () => {
    renderPage()
    const row = (await screen.findByText('Iglesia Central')).closest('.group') as HTMLElement

    await userEvent.click(within(row).getByRole('button', { name: 'Eliminar' }))
    // Confirm dialog
    await userEvent.click(await screen.findByRole('button', { name: 'Si, Eliminar' }))

    await waitFor(() => {
      expect(deleteChurch).toHaveBeenCalledTimes(1)
    })
    expect(vi.mocked(deleteChurch).mock.calls[0][0]).toBe(1)
  })
})
