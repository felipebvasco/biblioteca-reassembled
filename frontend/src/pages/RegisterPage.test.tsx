import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import App from '../App'
import { NOT_LOGGED_IN, mockApi, renderWithProviders, requestBody } from '../test/render'

const CEP_OK = {
  body: {
    cep: '01310100',
    street: 'Avenida Paulista',
    neighborhood: 'Bela Vista',
    city: 'São Paulo',
    state: 'SP',
  },
}

async function fillForm() {
  await userEvent.type(await screen.findByLabelText(/Nome completo/), 'Maria da Silva')
  await userEvent.type(screen.getByLabelText(/^CPF/), '52998224725')
  await userEvent.type(screen.getByLabelText(/Data de nascimento/), '20051990')
  await userEvent.type(screen.getByLabelText(/E-mail/), 'maria@example.com')
  await userEvent.type(screen.getByLabelText(/Telefone/), '11987654321')
  await userEvent.type(screen.getByLabelText(/^CEP/), '01310100')
  await waitFor(() => expect(screen.getByLabelText(/Logradouro/)).toHaveValue('Avenida Paulista'))
  await userEvent.type(screen.getByLabelText(/Número/), '1000')
  await userEvent.type(screen.getByLabelText(/^Senha/), 'Biblioteca#2026')
  await userEvent.type(screen.getByLabelText(/Confirme a senha/), 'Biblioteca#2026')
}

describe('RegisterPage', () => {
  it('shows validation errors when submitted empty', async () => {
    mockApi({ 'GET /api/auth/me/': NOT_LOGGED_IN })
    renderWithProviders(<App />, { route: '/register' })

    await userEvent.click(await screen.findByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByText('Informe seu nome completo')).toBeInTheDocument()
    expect(screen.getByText('Informe um CPF válido')).toBeInTheDocument()
    expect(screen.getByText('Informe uma data válida (DD/MM/AAAA)')).toBeInTheDocument()
  })

  it('fills the address from the CEP and sends normalized data', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me/': NOT_LOGGED_IN,
      'GET /api/cep/01310100/': CEP_OK,
      'POST /api/auth/register/': {
        status: 201,
        body: { detail: 'Conta criada. Verifique seu e-mail para confirmar o endereço.' },
      },
    })
    renderWithProviders(<App />, { route: '/register' })

    await fillForm()
    expect(screen.getByLabelText(/Bairro/)).toHaveValue('Bela Vista')
    expect(screen.getByLabelText(/Cidade/)).toHaveValue('São Paulo')
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByText('Quase lá!')).toBeInTheDocument()
    expect(requestBody(fetchMock, 'POST /api/auth/register/')).toEqual({
      full_name: 'Maria da Silva',
      cpf: '52998224725',
      birth_date: '1990-05-20',
      email: 'maria@example.com',
      phone: '11987654321',
      cep: '01310100',
      street: 'Avenida Paulista',
      number: '1000',
      complement: '',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
      password: 'Biblioteca#2026',
    })
  })

  it('shows field errors returned by the API', async () => {
    mockApi({
      'GET /api/auth/me/': NOT_LOGGED_IN,
      'GET /api/cep/01310100/': CEP_OK,
      'POST /api/auth/register/': {
        status: 400,
        body: { cpf: ['Já existe uma conta com este CPF.'] },
      },
    })
    renderWithProviders(<App />, { route: '/register' })

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByText('Já existe uma conta com este CPF.')).toBeInTheDocument()
  })

  it('lets the address be typed by hand when the CEP is not found', async () => {
    mockApi({
      'GET /api/auth/me/': NOT_LOGGED_IN,
      'GET /api/cep/99999999/': { status: 404, body: { code: 'cep_not_found', detail: 'x' } },
    })
    renderWithProviders(<App />, { route: '/register' })

    await userEvent.type(await screen.findByLabelText(/^CEP/), '99999999')

    expect(
      await screen.findByText('CEP não encontrado. Preencha o endereço manualmente.'),
    ).toBeInTheDocument()
  })
})
