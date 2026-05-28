import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DetailModal } from './detail-modal'

describe('DetailModal', () => {
  const rows = [
    { label: 'Correo', value: 'ana@demo.dev' },
    { label: 'Rol', value: 'Ayudante' }
  ]

  it('renders the title and rows when open', () => {
    render(
      <DetailModal isOpen title="Ana Rodriguez" subtitle="Ayudante" onClose={() => {}} rows={rows} />
    )
    expect(screen.getByText('Ana Rodriguez')).toBeInTheDocument()
    expect(screen.getByText('Correo')).toBeInTheDocument()
    expect(screen.getByText('ana@demo.dev')).toBeInTheDocument()
    expect(screen.getByText('Rol')).toBeInTheDocument()
  })

  it('renders nothing when closed', () => {
    render(
      <DetailModal isOpen={false} title="Ana Rodriguez" onClose={() => {}} rows={rows} />
    )
    expect(screen.queryByText('Ana Rodriguez')).not.toBeInTheDocument()
  })
})
