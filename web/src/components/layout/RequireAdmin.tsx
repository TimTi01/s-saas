import { Navigate, Outlet } from 'react-router'
import { useStore } from '@/data/store'

/** Administrator pages. Everyone else is sent home (the server refuses them as well). */
export function RequireAdmin() {
  const { snapshot } = useStore()
  if (snapshot?.user.role !== 'admin') return <Navigate to="/" replace />
  return <Outlet />
}
