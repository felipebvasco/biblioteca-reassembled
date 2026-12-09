import { Center, Loader } from '@mantine/core'
import { Navigate, Outlet, useLocation } from 'react-router'

import { useAuth } from './useAuth'

function FullPageLoader() {
  return (
    <Center h="60vh">
      <Loader />
    </Center>
  )
}

/** Pages that need a logged-in user. Others are sent to /login and come back afterwards. */
export function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}

/** Pages only for visitors who are not logged in (login, sign-up...). */
export function GuestOnly() {
  const { user, loading } = useAuth()
  if (loading) return <FullPageLoader />
  if (user) return <Navigate to="/" replace />
  return <Outlet />
}
