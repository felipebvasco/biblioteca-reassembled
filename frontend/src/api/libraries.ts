import type { StaffRole } from './auth'
import { api } from './client'

export interface LibrarySummary {
  id: number
  name: string
  city: string
  state: string
  is_member: boolean
}

export interface AddressData {
  cep: string
  street: string
  number: string
  complement: string
  neighborhood: string
  city: string
  state: string
}

export interface LibraryDetail extends AddressData {
  id: number
  name: string
  phone: string
  email: string
}

export interface PlatformLibrary extends LibraryDetail {
  cnpj: string
  is_active: boolean
  created_at: string
  owners: { full_name: string; email: string }[]
}

export interface PersonInvite {
  cpf: string
  full_name?: string
  email?: string
}

export type PlatformLibraryInput = Omit<PlatformLibrary, 'id' | 'is_active' | 'created_at' | 'owners'>

export interface StaffEntry {
  id: number
  user: { full_name: string; cpf: string; email: string }
  role: StaffRole
  is_active: boolean
  invitation_pending: boolean
  created_at: string
}

const query = (params: Record<string, string>) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== ''))
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const librariesApi = {
  list: (q = '') => api<LibrarySummary[]>(`/libraries/${query({ q })}`),
  detail: (id: number) => api<LibraryDetail>(`/libraries/${id}/`),
  join: (id: number) => api<void>(`/libraries/${id}/join/`, 'POST'),
  leave: (id: number) => api<void>(`/libraries/${id}/leave/`, 'POST'),

  staff: (libraryId: number) => api<StaffEntry[]>(`/libraries/${libraryId}/staff/`),
  addStaff: (libraryId: number, data: PersonInvite & { role: StaffRole }) =>
    api<StaffEntry>(`/libraries/${libraryId}/staff/`, 'POST', data),
  updateStaff: (libraryId: number, staffId: number, data: { role?: StaffRole; is_active?: boolean }) =>
    api<StaffEntry>(`/libraries/${libraryId}/staff/${staffId}/`, 'PATCH', data),
  sendPasswordLink: (libraryId: number, staffId: number) =>
    api<void>(`/libraries/${libraryId}/staff/${staffId}/send-password-link/`, 'POST'),
}

export const platformApi = {
  libraries: (q = '') => api<PlatformLibrary[]>(`/platform/libraries/${query({ q })}`),
  createLibrary: (data: PlatformLibraryInput & { owner: PersonInvite }) =>
    api<PlatformLibrary>('/platform/libraries/', 'POST', data),
  updateLibrary: (id: number, data: Partial<PlatformLibraryInput> & { is_active?: boolean }) =>
    api<PlatformLibrary>(`/platform/libraries/${id}/`, 'PATCH', data),
}
