import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from './App'
import i18n from './i18n'
import { renderWithProviders } from './test/render'

interface FakeResponse {
  ok?: boolean
  status?: number
  body?: unknown
}

function mockFetch(response: FakeResponse) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: response.ok ?? true,
      status: response.status ?? 200,
      json: async () => response.body,
    }),
  )
}

describe('App', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('pt-BR')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the interface in Portuguese by default', async () => {
    mockFetch({ body: { status: 'ok', database: 'ok' } })
    renderWithProviders(<App />)

    expect(screen.getByText('Sistema de gestão de bibliotecas')).toBeInTheDocument()
    expect(await screen.findByText('Servidor e banco de dados funcionando')).toBeInTheDocument()
  })

  it('switches the interface to English', async () => {
    mockFetch({ body: { status: 'ok', database: 'ok' } })
    renderWithProviders(<App />)

    await userEvent.click(screen.getByText('EN'))

    expect(await screen.findByText('Library management system')).toBeInTheDocument()
    expect(localStorage.getItem('language')).toBe('en')
  })

  it('reports when the server is unreachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch({ ok: false, status: 503 })
    renderWithProviders(<App />)

    expect(await screen.findByText('Não foi possível conectar ao servidor')).toBeInTheDocument()
  })
})
