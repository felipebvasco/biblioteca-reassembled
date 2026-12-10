import { api } from './client'
import type { PendingDocument } from './legal'

export type StaffRole = 'owner' | 'manager' | 'worker'

export interface StaffRoleEntry {
  library_id: number
  library_name: string
  role: StaffRole
  /** Membership requests of members aged 15-17 waiting for this library's approval. */
  pending_requests: number
}

export interface MembershipEntry {
  library_id: number
  library_name: string
}

export interface User {
  id: number
  cpf: string
  full_name: string
  email: string
  email_verified: boolean
  birth_date: string
  phone: string
  cep: string
  street: string
  number: string
  complement: string
  neighborhood: string
  city: string
  state: string
  is_platform_admin: boolean
  staff_roles: StaffRoleEntry[]
  memberships: MembershipEntry[]
  profile_complete: boolean
  pending_documents: PendingDocument[]
  is_minor: boolean
  guardian: Guardian | null
  /** Language of the person's emails; empty until they pick one. */
  language: EmailLanguage | ''
  /** Off: no due-date reminders or receipts (line arrivals and fines are always sent). */
  email_reminders: boolean
}

export type EmailLanguage = 'pt-br' | 'en'

export interface Preferences {
  language?: EmailLanguage
  email_reminders?: boolean
}

export type GuardianRelationship = 'father' | 'mother' | 'legal_guardian' | 'other'

export interface Guardian {
  full_name: string
  cpf: string
  phone: string
  email: string
  relationship: GuardianRelationship
}

export interface RegisterData {
  cpf: string
  full_name: string
  email: string
  birth_date: string
  phone: string
  cep: string
  street: string
  number: string
  complement: string
  neighborhood: string
  city: string
  state: string
  password: string
  accepted_document_ids: number[]
  /** Required for people aged 15-17. */
  guardian?: Guardian
}

export interface Address {
  cep: string
  street: string
  neighborhood: string
  city: string
  state: string
}

interface Detail {
  detail: string
}

export const authApi = {
  me: () => api<User>('/auth/me/'),
  updatePreferences: (data: Preferences) => api<User>('/auth/me/preferences/', 'PATCH', data),
  login: (cpf: string, password: string, rememberMe: boolean) =>
    api<User>('/auth/login/', 'POST', { cpf, password, remember_me: rememberMe }),
  logout: () => api<void>('/auth/logout/', 'POST'),
  register: (data: RegisterData) => api<Detail>('/auth/register/', 'POST', data),
  verifyEmail: (uid: string, token: string) =>
    api<Detail>('/auth/verify-email/', 'POST', { uid, token }),
  resendVerification: (email: string) =>
    api<Detail>('/auth/resend-verification/', 'POST', { email }),
  requestPasswordReset: (email: string) => api<Detail>('/auth/password-reset/', 'POST', { email }),
  confirmPasswordReset: (uid: string, token: string, newPassword: string) =>
    api<Detail>('/auth/password-reset/confirm/', 'POST', {
      uid,
      token,
      new_password: newPassword,
    }),
  lookupCep: (cep: string) => api<Address>(`/cep/${cep}/`),
}
