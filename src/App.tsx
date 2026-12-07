import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { DashboardPage } from './pages/DashboardPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { SettingsPage } from './pages/SettingsPage'
import { useApplyTheme, useToken } from './settings/hooks'
import { SyncProvider } from './sync/SyncProvider'

/** Sends anyone without a token to the connect screen. */
function RequireToken() {
  const [token] = useToken()
  return token ? <Outlet /> : <Navigate to="/connect" replace />
}

export default function App() {
  useApplyTheme()

  // HashRouter: GitHub Pages has no server-side rewrites, so routes live after the "#".
  return (
    <HashRouter>
      <SyncProvider>
        <Routes>
          <Route path="/connect" element={<OnboardingPage />} />
          <Route element={<RequireToken />}>
            <Route element={<Layout />}>
              <Route index element={<DashboardPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SyncProvider>
    </HashRouter>
  )
}
