import { Navigate, Outlet } from 'react-router'
import { useStore } from '@/data/store'

/** Pages of a client company. An administrator has no company of their own and works in /admin. */
export function RequireMember() {
  const { snapshot } = useStore()
  if (snapshot?.user.role === 'admin') return <Navigate to="/admin" replace />
  return <Outlet />
}
