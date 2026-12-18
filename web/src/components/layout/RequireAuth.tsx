import { Navigate, Outlet, useLocation } from 'react-router'
import { useTenant } from '@/hooks/useTenant'

/** Only signed-in users may see the app. Everyone else goes to /login. */
export function RequireAuth() {
  const tenant = useTenant()
  const location = useLocation()
  if (!tenant) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <Outlet />
}
