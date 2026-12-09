import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import App from '../App'
import type { User } from '../api/auth'
import { MARIA, mockApi, renderWithProviders } from '../test/render'

const HEALTH = { body: { status: 'ok', database: 'ok' } }

function renderAs(user: Partial<User>, route = '/') {
  mockApi({ 'GET /api/auth/me/': { body: { ...MARIA, ...user } }, 'GET /api/health/': HEALTH })
  renderWithProviders(<App />, { route })
}

async function menuLinks() {
  const nav = await screen.findByRole('navigation', { name: 'Menu' })
  return within(nav)
    .getAllByRole('link')
    .map((link) => link.textContent)
}

describe('role-based navigation', () => {
  it('a visitor sees Home and Libraries', async () => {
    renderAs({})
    expect(await menuLinks()).toEqual(['Início', 'Bibliotecas'])
    expect(screen.queryByLabelText('Acessar como')).not.toBeInTheDocument()
  })

  it('staff see approvals with the number of pending requests', async () => {
    renderAs({
      staff_roles: [{ library_id: 1, library_name: 'Central', role: 'worker', pending_requests: 2 }],
    })
    expect(await menuLinks()).toEqual(['Início', 'Aprovações2'])
    const nav = screen.getByRole('navigation', { name: 'Menu' })
    expect(within(nav).getByLabelText('2 pendentes')).toBeInTheDocument()
    // The home page shortcut shows the same count.
    expect(screen.getByRole('link', { name: /Aprovações.*Pedidos de menores/ })).toBeInTheDocument()
  })

  it('an owner sees the staff page; a worker does not', async () => {
    renderAs({
      staff_roles: [
        { library_id: 1, library_name: 'Central', role: 'owner', pending_requests: 0 },
        { library_id: 2, library_name: 'Bairro', role: 'worker', pending_requests: 0 },
      ],
    })
    expect(await menuLinks()).toEqual(['Início', 'Aprovações', 'Equipe'])

    await userEvent.click(screen.getByRole('combobox', { name: 'Acessar como' }))
    await userEvent.click(await screen.findByText('Bairro · Funcionário'))

    expect(await menuLinks()).toEqual(['Início', 'Aprovações'])
    expect(localStorage.getItem('activeContext')).toBe('staff:2')
  })

  it('the platform admin sees library management', async () => {
    renderAs({ is_platform_admin: true })
    expect(await menuLinks()).toEqual(['Início', 'Gerenciar bibliotecas', 'Termos e privacidade'])
  })

  it('restores the saved context', async () => {
    localStorage.setItem('activeContext', 'member:3')
    renderAs({
      staff_roles: [{ library_id: 1, library_name: 'Central', role: 'worker', pending_requests: 0 }],
      memberships: [{ library_id: 3, library_name: 'Leitura' }],
    })
    expect(await menuLinks()).toEqual(['Início', 'Minha biblioteca', 'Bibliotecas'])
  })

  it('blocks the staff page for someone who is not owner there', async () => {
    renderAs(
      { staff_roles: [{ library_id: 1, library_name: 'Central', role: 'manager', pending_requests: 0 }] },
      '/library/1/staff',
    )
    expect(await screen.findByText('Página não encontrada')).toBeInTheDocument()
  })
})
