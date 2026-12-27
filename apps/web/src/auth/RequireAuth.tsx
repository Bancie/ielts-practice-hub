import { Navigate, Outlet, useLocation } from 'react-router'
import { isAuthenticated } from './session.ts'

export function RequireAuth() {
  const location = useLocation()

  if (!isAuthenticated()) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <Outlet />
}
