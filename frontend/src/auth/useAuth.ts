import { createContext, useContext } from 'react'

import type { User } from '../api/auth'

export interface AuthState {
  user: User | null
  loading: boolean
  login: (cpf: string, password: string, rememberMe: boolean) => Promise<User>
  logout: () => Promise<void>
  /** Reload the user (roles and memberships) after something changed them. */
  refresh: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}
