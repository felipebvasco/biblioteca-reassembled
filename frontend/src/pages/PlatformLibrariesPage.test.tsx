import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import App from '../App'
import { MARIA, mockApi, renderWithProviders, requestBody } from '../test/render'

const ADMIN = { ...MARIA, is_platform_admin: true }

describe('PlatformLibrariesPage', () => {
  it('creates a library with its first owner', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me/': { body: ADMIN },
      'GET /api/platform/libraries/': { body: [] },
      'GET /api/cep/01310100/': {
        body: {
          cep: '01310100',
          street: 'Avenida Paulista',
          neighborhood: 'Bela Vista',
          city: 'São Paulo',
          state: 'SP',
        },
      },
      'POST /api/platform/libraries/': { status: 201, body: {} },
    })
    renderWithProviders(<App />, { route: '/platform/libraries' })

    await userEvent.click(await screen.findByRole('button', { name: 'Nova biblioteca' }))
    const dialog = await screen.findByRole('dialog')
    const field = (label: RegExp | string) => within(dialog).getByLabelText(label)

    await userEvent.type(field(/Nome da biblioteca/), 'Biblioteca do Bairro')
    await userEvent.type(field(/CNPJ/), '11222333000181')
    expect(field(/CNPJ/)).toHaveValue('11.222.333/0001-81')
    await userEvent.type(field(/Telefone/), '1133334444')
    await userEvent.type(field(/E-mail de contato/), 'contato@bairro.example')
    await userEvent.type(field(/^CEP/), '01310100')
    await within(dialog).findByDisplayValue('Avenida Paulista')
    await userEvent.type(field(/Número/), '200')
    await userEvent.type(field(/^CPF/), '11144477735')
    await userEvent.type(field('Nome completo'), 'Dona Ana')
    await userEvent.type(field('E-mail'), 'ana@example.com')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Biblioteca salva.')).toBeInTheDocument()
    expect(requestBody(fetchMock, 'POST /api/platform/libraries/')).toEqual({
      name: 'Biblioteca do Bairro',
      cnpj: '11222333000181',
      phone: '1133334444',
      email: 'contato@bairro.example',
      cep: '01310100',
      street: 'Avenida Paulista',
      number: '200',
      complement: '',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
      owner: { cpf: '11144477735', full_name: 'Dona Ana', email: 'ana@example.com' },
    })
    // Types a whole library form: slow on busy machines.
  }, 20000)

  it('is not available to other users', async () => {
    mockApi({ 'GET /api/auth/me/': { body: MARIA } })
    renderWithProviders(<App />, { route: '/platform/libraries' })
    expect(await screen.findByText('Página não encontrada')).toBeInTheDocument()
  })
})
