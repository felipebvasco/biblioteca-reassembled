import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import App from '../App'
import type { StaffDataRequest, StaffDataRequestDetail } from '../api/privacy'
import { MARIA, mockApi, privacyInfo, renderWithProviders, requestBody } from '../test/render'

const staff = (role: string, open = 0) => ({
  ...MARIA,
  staff_roles: [
    {
      library_id: 2,
      library_name: 'Central',
      role,
      pending_requests: 0,
      open_privacy_requests: open,
    },
  ],
})
const MEMBER = (pending = false) => ({
  ...MARIA,
  memberships: [{ library_id: 2, library_name: 'Central', policy_pending: pending }],
})

const ROW: StaffDataRequest = {
  id: 9,
  member: { id: 5, name: 'Carla Teste', card: '48210937' },
  kind: 'correction',
  kind_label: 'Correção de dados',
  status: 'received',
  status_label: 'Recebido',
  created_at: '2026-12-03T10:00:00-03:00',
  due_on: '2026-12-18',
  days_left: 2,
  closed_at: null,
}
const DETAIL: StaffDataRequestDetail = {
  ...ROW,
  description: 'Meu telefone está errado',
  draft_answer: '',
  answer: '',
  closed_by: null,
  updates: [
    {
      status: 'received',
      status_label: 'Recebido',
      created_at: '2026-12-03T10:00:00-03:00',
      by: 'Carla Teste',
    },
  ],
}
const LIST = {
  body: {
    count: 1,
    next: null,
    previous: null,
    results: [ROW],
    counts: { open: 1, due: 1, closed: 0, all: 1 },
  },
}
const POLICY = {
  version: 3,
  published_at: '2026-12-10T10:00:00-03:00',
  content: '## Câmeras\n\nGuardamos as imagens por 30 dias.',
  changes: 'Incluímos as regras sobre câmeras.',
}

describe('LGPD panel (staff)', () => {
  it('shows the badge, lists requests and answers one', async () => {
    const user = userEvent.setup()
    let answered = false
    const fetchMock = mockApi({
      'GET /api/auth/me/': () => ({ body: staff('manager', answered ? 0 : 1) }),
      'GET /api/libraries/2/privacy/manage/requests/?status=open&page=1': LIST,
      'GET /api/libraries/2/privacy/manage/requests/9/': { body: DETAIL },
      'POST /api/libraries/2/privacy/manage/requests/9/status/': () => {
        answered = true
        return {
          body: {
            ...DETAIL,
            status: 'answered',
            status_label: 'Respondido',
            days_left: null,
            closed_at: '2026-12-15T10:00:00-03:00',
            closed_by: 'Maria da Silva',
            answer: 'Corrigimos o telefone.',
          },
        }
      },
    })
    renderWithProviders(<App />, { route: '/library/2/privacy' })

    expect(await screen.findByRole('link', { name: /LGPD\s*1/ })).toBeInTheDocument()
    expect(await screen.findByRole('radio', { name: 'Em aberto · 1' })).toBeInTheDocument()
    expect(screen.getByText('Faltam 2 dias')).toBeInTheDocument()
    expect(screen.getByText('4821 0937')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Carla Teste/ }))
    expect(await screen.findByText('Meu telefone está errado')).toBeInTheDocument()

    // Answering needs a text.
    await user.click(screen.getByRole('combobox', { name: 'Nova situação' }))
    await user.click(await screen.findByRole('option', { name: 'Respondido', hidden: true }))
    await user.click(screen.getByRole('button', { name: 'Enviar resposta' }))
    expect(await screen.findByText('Escreva a resposta ao membro.')).toBeInTheDocument()

    await user.type(
      screen.getByRole('textbox', { name: /Resposta ao membro/ }),
      'Corrigimos o telefone.',
    )
    await user.click(screen.getByRole('button', { name: 'Enviar resposta' }))
    expect(await screen.findByText('Resposta enviada por Maria da Silva')).toBeInTheDocument()
    expect(
      requestBody(fetchMock, 'POST /api/libraries/2/privacy/manage/requests/9/status/'),
    ).toEqual({ status: 'answered', answer: 'Corrigimos o telefone.' })
  })

  it('publishes a new policy version only with the summary in both languages', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      'GET /api/auth/me/': { body: staff('owner') },
      'GET /api/libraries/2/privacy/manage/requests/?status=open&page=1': LIST,
      'GET /api/libraries/2/privacy/manage/policy/': {
        body: {
          current: {
            version: 1,
            published_at: '2026-09-10T10:00:00-03:00',
            published_by: 'Ana',
            content_pt: 'Texto',
            content_en: 'Text',
            changes_pt: '',
            changes_en: '',
          },
          versions: [{ version: 1, published_at: '2026-09-10T10:00:00-03:00' }],
          accepted_by: 4,
          members: 5,
        },
      },
      'POST /api/libraries/2/privacy/manage/policy/': { status: 201, body: {} },
    })
    renderWithProviders(<App />, { route: '/library/2/privacy' })

    await user.click(await screen.findByRole('tab', { name: 'Política de privacidade' }))
    expect(await screen.findByText('Aceita por 4 de 5 membros')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Publicar versão 2' }))
    expect((await screen.findAllByText('Campo obrigatório')).length).toBeGreaterThan(0)

    await user.type(
      screen.getByRole('textbox', { name: /Resumo das mudanças \(português\)/ }),
      'Câmeras',
    )
    await user.click(screen.getByRole('radio', { name: 'English' }))
    await user.type(
      screen.getByRole('textbox', { name: /Resumo das mudanças \(inglês\)/ }),
      'Cameras',
    )
    await user.click(screen.getByRole('button', { name: 'Publicar versão 2' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Publicar versão 2' }))
    expect(await screen.findByText('Versão 2 publicada.')).toBeInTheDocument()
    expect(requestBody(fetchMock, 'POST /api/libraries/2/privacy/manage/policy/')).toEqual({
      content_pt: 'Texto',
      content_en: 'Text',
      changes_pt: 'Câmeras',
      changes_en: 'Cameras',
    })
  })

  it('saves the DPO with an optional phone', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      'GET /api/auth/me/': { body: staff('manager') },
      'GET /api/libraries/2/privacy/manage/requests/?status=open&page=1': LIST,
      'GET /api/libraries/2/privacy/manage/dpo/': { body: { dpo: null } },
      'PUT /api/libraries/2/privacy/manage/dpo/': {
        body: { name: 'Fernanda Rocha', email: 'dpo@example.com', phone: '' },
      },
    })
    renderWithProviders(<App />, { route: '/library/2/privacy' })

    await user.click(await screen.findByRole('tab', { name: 'Encarregado (DPO)' }))
    expect(await screen.findByText(/Nenhum encarregado cadastrado/)).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: /Nome/ }), 'Fernanda Rocha')
    await user.type(screen.getByRole('textbox', { name: /E-mail/ }), 'dpo@example.com')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Encarregado salvo.')).toBeInTheDocument()
    expect(requestBody(fetchMock, 'PUT /api/libraries/2/privacy/manage/dpo/')).toEqual({
      name: 'Fernanda Rocha',
      email: 'dpo@example.com',
      phone: '',
    })
  })

  it('is not open to workers', async () => {
    mockApi({ 'GET /api/auth/me/': { body: staff('worker') } })
    renderWithProviders(<App />, { route: '/library/2/privacy' })
    expect(await screen.findByText(/não tem acesso|Página não encontrada/i)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /LGPD/ })).not.toBeInTheDocument()
  })
})

describe('privacy (members)', () => {
  it('sends a request; the description is optional for access', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      'GET /api/auth/me/': { body: MEMBER() },
      'GET /api/libraries/2/privacy/': privacyInfo(2, {
        is_member: true,
        can_request: true,
        dpo: { name: 'Fernanda Rocha', email: 'dpo@example.com', phone: '1133334444' },
        kinds: [
          { value: 'access', label: 'Acessar meus dados', description_required: false },
          { value: 'correction', label: 'Corrigir dados', description_required: true },
        ],
        requests: [
          {
            id: 1,
            kind: 'sharing',
            kind_label: 'Saber com quem meus dados são compartilhados',
            description: 'Com quem?',
            status: 'answered',
            status_label: 'Respondido',
            created_at: '2026-11-10T10:00:00-03:00',
            due_on: '2026-11-25',
            answer: 'Com ninguém.',
            closed_at: '2026-11-20T10:00:00-03:00',
          },
        ],
      }),
      'POST /api/libraries/2/privacy/requests/': { status: 201, body: {} },
    })
    renderWithProviders(<App />, { route: '/libraries/2/privacy' })

    expect(await screen.findByText('(11) 3333-4444')).toBeInTheDocument()
    expect(screen.getByText('Com ninguém.')).toBeInTheDocument()
    expect(screen.getByText(/Esta biblioteca não tem política própria/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    expect(
      await screen.findByText('Escolha o tipo de pedido', {
        selector: '.mantine-InputWrapper-error',
      }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('combobox', { name: 'O que você quer?' }))
    await user.click(
      await screen.findByRole('option', { name: 'Acessar meus dados', hidden: true }),
    )
    expect(screen.getByText('Opcional para este tipo de pedido.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    expect(await screen.findByText(/Pedido enviado/)).toBeInTheDocument()
    expect(requestBody(fetchMock, 'POST /api/libraries/2/privacy/requests/')).toEqual({
      kind: 'access',
      description: '',
    })
  })

  it('asks to accept a new library policy; "Agora não" waits until the next session', async () => {
    const user = userEvent.setup()
    sessionStorage.clear()
    let accepted = false
    const fetchMock = mockApi({
      'GET /api/auth/me/': () => ({ body: MEMBER(!accepted) }),
      'GET /api/libraries/2/privacy/': () =>
        privacyInfo(2, {
          is_member: true,
          policy: POLICY,
          accepted_at: accepted ? '2026-12-15T10:00:00-03:00' : null,
        }),
      'POST /api/libraries/2/privacy/accept/': () => {
        accepted = true
        return { body: { version: 3 } }
      },
    })
    const { unmount } = renderWithProviders(<App />, { route: '/libraries/2/privacy' })

    let dialog = await screen.findByRole('dialog', {
      name: 'A política de privacidade desta biblioteca mudou',
    })
    expect(within(dialog).getByText('Incluímos as regras sobre câmeras.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Agora não' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(JSON.parse(sessionStorage.getItem('policy-later') ?? '[]')).toEqual(['2:3'])

    // The page still offers it.
    await user.click(screen.getByRole('button', { name: 'Ler e aceitar' }))
    dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Li e aceito' }))
    expect(await screen.findByText('Obrigado! A política foi aceita.')).toBeInTheDocument()
    expect(requestBody(fetchMock, 'POST /api/libraries/2/privacy/accept/')).toEqual({ version: 3 })
    expect(
      await screen.findByText('Aceita por você em 15/12/2026.', { exact: false }),
    ).toBeInTheDocument()
    unmount()
  })
})
