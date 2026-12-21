import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { RequireAdmin } from '@/components/layout/RequireAdmin'
import { RequireMember } from '@/components/layout/RequireMember'
import { RequireAuth } from '@/components/layout/RequireAuth'
import { useStore } from '@/data/store'
import { AdminCompaniesPage } from '@/features/admin/AdminCompaniesPage'
import { AdminCostsPage } from '@/features/admin/AdminCostsPage'
import { AdminCompanyPage } from '@/features/admin/AdminCompanyPage'
import { AdminInvitesPage } from '@/features/admin/AdminInvitesPage'
import { AdminSettingsPage } from '@/features/admin/AdminSettingsPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { ConversationPage } from '@/features/conversations/ConversationPage'
import { ConversationsPage } from '@/features/conversations/ConversationsPage'
import { CustomerPage } from '@/features/customers/CustomerPage'
import { CustomersPage } from '@/features/customers/CustomersPage'
import { PipelinePage } from '@/features/pipeline/PipelinePage'
import { SettingsPage } from '@/features/settings/SettingsPage'

/** Administrators start in the admin area, everyone else with the chats. */
function Home() {
  const { snapshot } = useStore()
  return <Navigate to={snapshot?.user.role === 'admin' ? '/admin' : '/conversations'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<Home />} />
          <Route element={<RequireMember />}>
            <Route path="/conversations" element={<ConversationsPage />} />
            <Route path="/conversations/:id" element={<ConversationPage />} />
            <Route path="/pipeline" element={<PipelinePage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/customers/:id" element={<CustomerPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<AdminCompaniesPage />} />
            <Route path="/admin/companies/:id" element={<AdminCompanyPage />} />
            <Route path="/admin/costs" element={<AdminCostsPage />} />
            <Route path="/admin/invites" element={<AdminInvitesPage />} />
            <Route path="/admin/settings" element={<AdminSettingsPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
