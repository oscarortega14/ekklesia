import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

// Mock page chrome (pulls in auth context / notifications / realtime).
vi.mock('@/components/dashboard/sidebar', () => ({ Sidebar: () => null }))
vi.mock('@/components/dashboard/header', () => ({
  Header: ({ title }: { title: string }) => <header>{title}</header>,
}))

// Mock the data layer.
vi.mock('@/lib/api/users', () => ({
  listUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
}))
vi.mock('@/lib/api/churches', () => ({ listChurches: vi.fn() }))
vi.mock('@/lib/api/ministries', () => ({ listMinistries: vi.fn() }))

import { Route } from './users'
import { listUsers, createUser } from '@/lib/api/users'
import { listChurches } from '@/lib/api/churches'
import { listMinistries } from '@/lib/api/ministries'
import { I18nProvider } from '@/lib/i18n'
import { useAuthStore } from '@/lib/auth/store'

const UsersPage = Route.options.component as () => ReactNode

const USERS = [
  {
    id: 1, email: 'ana@demo.dev', first_name: 'Ana', last_name: 'Rodriguez', full_name: 'Ana Rodriguez',
    role: 'assistant' as const, ministry_id: 1, ministry_name: 'Min A', church_id: 2, church_name: 'Iglesia Central', locale: 'es' as const,
  },
  {
    id: 2, email: 'carlos@demo.dev', first_name: 'Carlos', last_name: 'Mendez', full_name: 'Carlos Mendez',
    role: 'pastor' as const, ministry_id: 1, ministry_name: 'Min A', church_id: 2, church_name: 'Iglesia Central', locale: 'es' as const,
  },
]

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={qc}>
      <I18nProvider>
        <UsersPage />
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
  vi.mocked(listUsers).mockResolvedValue(USERS as never)
  vi.mocked(listChurches).mockResolvedValue([
    { id: 2, name: 'Iglesia Central' } as never,
  ])
  vi.mocked(listMinistries).mockResolvedValue([
    { id: 1, name: 'Min A', slug: 'min-a' } as never,
  ])
  vi.mocked(createUser).mockResolvedValue({ id: 3 } as never)
})

describe('SuperAdmin Users page', () => {
  it('renders users fetched from the API', async () => {
    renderPage()
    expect(await screen.findByText('Ana Rodriguez')).toBeInTheDocument()
    expect(screen.getByText('Carlos Mendez')).toBeInTheDocument()
    expect(listUsers).toHaveBeenCalledWith({ perPage: 100 })
  })

  it('filters the table by the search query', async () => {
    renderPage()
    await screen.findByText('Ana Rodriguez')

    await userEvent.type(screen.getByPlaceholderText('Buscar usuarios...'), 'carlos')

    await waitFor(() => {
      expect(screen.queryByText('Ana Rodriguez')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Carlos Mendez')).toBeInTheDocument()
  })

  it('creates a user through the modal and calls the API with the form payload', async () => {
    renderPage()
    await screen.findByText('Ana Rodriguez')

    await userEvent.click(screen.getByRole('button', { name: 'Nuevo Usuario' }))

    // Modal is open.
    expect(await screen.findByText('Crea un nuevo usuario en el sistema')).toBeInTheDocument()

    await userEvent.type(screen.getByPlaceholderText('Juan'), 'Pedro')
    await userEvent.type(screen.getByPlaceholderText('Perez'), 'Lopez')
    await userEvent.type(screen.getByPlaceholderText('correo@iglesia.com'), 'pedro@demo.dev')
    await userEvent.type(screen.getByPlaceholderText('Minimo 8 caracteres'), 'secret123')
    await userEvent.selectOptions(screen.getByLabelText('Rol', { exact: false }), 'pastor')
    await userEvent.selectOptions(screen.getByLabelText('Ministerio', { exact: false }), '1')

    await userEvent.click(screen.getByRole('button', { name: 'Crear Usuario' }))

    await waitFor(() => {
      expect(createUser).toHaveBeenCalledTimes(1)
    })
    // react-query passes (variables, context); assert on the variables only.
    expect(vi.mocked(createUser).mock.calls[0][0]).toEqual(
      expect.objectContaining({
        email: 'pedro@demo.dev',
        first_name: 'Pedro',
        last_name: 'Lopez',
        role: 'pastor',
        ministry_id: 1,
        church_id: undefined,
      }),
    )
  })

  it('opens the read-only profile dialog from the row menu', async () => {
    renderPage()
    const row = (await screen.findByText('Ana Rodriguez')).closest('tr') as HTMLElement

    // The row's action menu trigger is the only button in the row.
    await userEvent.click(within(row).getByRole('button'))
    await userEvent.click(await screen.findByText('Ver perfil'))

    // DetailModal (a dialog) shows the user's details; scope to it since the
    // email also appears in the table row.
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('ana@demo.dev')).toBeInTheDocument()
    expect(within(dialog).getByText('Min A')).toBeInTheDocument()
  })

  it('paginates the table at 10 rows per page', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      ...USERS[0], id: 100 + i, first_name: `User${i + 1}`, full_name: `User ${i + 1}`, email: `u${i + 1}@demo.dev`,
    }))
    vi.mocked(listUsers).mockResolvedValue(many as never)
    renderPage()

    await screen.findByText('User 1')
    expect(screen.getByText('1 / 2')).toBeInTheDocument()
    expect(screen.queryByText('User 11')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Siguiente/ }))

    expect(await screen.findByText('User 11')).toBeInTheDocument()
    expect(screen.queryByText('User 1')).not.toBeInTheDocument()
  })
})
