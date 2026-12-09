import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { authApi, type User } from '../api/auth'
import { ApiError, CONSENT_REQUIRED_EVENT } from '../api/client'

import { AuthContext } from './useAuth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    authApi
      .me()
      .then(setUser)
      .catch((error: unknown) => {
        // 401/403 simply means "not logged in".
        if (!(error instanceof ApiError)) console.error(error)
        setUser(null)
      })
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (cpf: string, password: string, rememberMe: boolean) => {
    const loggedIn = await authApi.login(cpf, password, rememberMe)
    setUser(loggedIn)
    return loggedIn
  }, [])

  const logout = useCallback(async () => {
    await authApi.logout()
    setUser(null)
  }, [])

  const refresh = useCallback(async () => {
    setUser(await authApi.me())
  }, [])

  // A new terms version published while logged in: reload the user to show the consent screen.
  useEffect(() => {
    const onConsentRequired = () => void refresh().catch(() => setUser(null))
    window.addEventListener(CONSENT_REQUIRED_EVENT, onConsentRequired)
    return () => window.removeEventListener(CONSENT_REQUIRED_EVENT, onConsentRequired)
  }, [refresh])

  const value = useMemo(
    () => ({ user, loading, login, logout, refresh }),
    [user, loading, login, logout, refresh],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
