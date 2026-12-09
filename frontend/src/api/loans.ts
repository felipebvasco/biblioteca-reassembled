import { api } from './client'
import type { CopyCondition } from './catalog'

export type LoanStatus = 'requested' | 'active' | 'returned' | 'cancelled' | 'expired'

export interface Loan {
  id: number
  status: LoanStatus
  status_display: string
  library: { id: number; name: string }
  item: {
    kind: 'book' | 'issue'
    /** Book id, or the magazine id for an issue. */
    id: number
    issue_id?: number
    title: string
    /** Authors (book) or issue number. */
    detail: string
    cover_url: string
  }
  registration_number: number
  requested_at: string
  hold_until: string
  picked_up_at: string | null
  due_date: string | null
  renewals: number
  renewals_left: number
  can_renew: boolean
  returned_at: string | null
  closed_at: string | null
}

export interface StaffLoan extends Loan {
  member: { id: number; full_name: string; cpf: string }
  condition: CopyCondition
}

/** The person's own open loan of a book or issue, shown on its page. */
export interface MyLoan {
  id: number
  status: 'requested' | 'active'
  hold_until: string
  due_date: string | null
}

export type LoanFilter = 'all' | 'active' | 'requested' | 'soon' | 'overdue'

export interface LibraryLoansPage {
  count: number
  next: string | null
  previous: string | null
  results: StaffLoan[]
  counts: Record<LoanFilter, number>
}

export interface LoanSettings {
  loan_days: number
  renewals_allowed: number
  max_active: number
  pickup_days: number
}

export interface MemberPanel {
  member: { id: number; full_name: string; cpf: string; is_minor: boolean }
  loans: StaffLoan[]
  max_active: number
  has_overdue: boolean
}

export interface CopyLookup {
  id: number
  registration_number: number
  title: string
  detail: string
  kind: 'book' | 'issue'
  condition: CopyCondition
  is_active: boolean
  loan: StaffLoan | null
}

export interface ConditionEntry {
  id: number
  condition: CopyCondition
  previous: CopyCondition | ''
  source: 'registered' | 'manual' | 'pickup' | 'return'
  source_display: string
  notes: string
  changed_by: string
  member: string
  created_at: string
}

const lib = (libraryId: number) => `/libraries/${libraryId}`

export const loansApi = {
  mine: (scope: 'current' | 'history' = 'current') =>
    api<Loan[]>(`/loans/${scope === 'history' ? '?scope=history' : ''}`),
  requestBook: (libraryId: number, bookId: number) =>
    api<Loan>(`${lib(libraryId)}/books/${bookId}/loan/`, 'POST'),
  requestIssue: (libraryId: number, issueId: number) =>
    api<Loan>(`${lib(libraryId)}/issues/${issueId}/loan/`, 'POST'),
  renew: (loanId: number) => api<Loan>(`/loans/${loanId}/renew/`, 'POST'),
  cancel: (loanId: number) => api<void>(`/loans/${loanId}/cancel/`, 'POST'),
  settings: (libraryId: number) => api<LoanSettings>(`${lib(libraryId)}/loan-settings/`),
  updateSettings: (libraryId: number, data: Partial<LoanSettings>) =>
    api<LoanSettings>(`${lib(libraryId)}/loan-settings/`, 'PATCH', data),
  // Circulation desk (staff)
  libraryLoans: (libraryId: number, filters: { status: LoanFilter; q: string; page: number }) => {
    const params = new URLSearchParams()
    if (filters.status !== 'all') params.set('status', filters.status)
    if (filters.q) params.set('q', filters.q)
    if (filters.page > 1) params.set('page', String(filters.page))
    const query = params.toString()
    return api<LibraryLoansPage>(`${lib(libraryId)}/loans/${query ? `?${query}` : ''}`)
  },
  overview: (libraryId: number) =>
    api<{ pickups: StaffLoan[]; overdue: StaffLoan[] }>(`${lib(libraryId)}/circulation/`),
  findMembers: (libraryId: number, q: string) =>
    api<{ id: number; full_name: string; cpf: string }[]>(
      `${lib(libraryId)}/circulation/members/?q=${encodeURIComponent(q)}`,
    ),
  member: (libraryId: number, userId: number) =>
    api<MemberPanel>(`${lib(libraryId)}/circulation/members/${userId}/`),
  findCopy: (libraryId: number, number: number) =>
    api<CopyLookup>(`${lib(libraryId)}/circulation/copies/${number}/`),
  pickup: (libraryId: number, loanId: number, data: { condition: CopyCondition; notes: string }) =>
    api<StaffLoan>(`${lib(libraryId)}/loans/${loanId}/pickup/`, 'POST', data),
  giveBack: (libraryId: number, loanId: number, data: { condition: CopyCondition; notes: string }) =>
    api<StaffLoan>(`${lib(libraryId)}/loans/${loanId}/return/`, 'POST', data),
  staffCancel: (libraryId: number, loanId: number) =>
    api<StaffLoan>(`${lib(libraryId)}/loans/${loanId}/staff-cancel/`, 'POST'),
  copyHistory: (libraryId: number, copyId: number) =>
    api<ConditionEntry[]>(`${lib(libraryId)}/copies/${copyId}/history/`),
}
