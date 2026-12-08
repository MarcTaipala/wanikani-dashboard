import { Link, NavLink, Outlet } from 'react-router'
import { NotificationCenter } from '../notifications/NotificationCenter'
import { useSync } from '../sync/syncContext'
import { SyncStatus } from './SyncStatus'

const REPO_URL = 'https://github.com/MarcTaipala/wanikani-dashboard'

/** Header, banners and footer around the signed-in pages. */
export function Layout() {
  const { error } = useSync()

  return (
    <div className="app">
      <header className="app-header">
        <div className="container header-inner">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden="true">
              鰐
            </span>
            WaniKani Dashboard
          </Link>
          <nav aria-label="Main">
            <NavLink to="/" end>
              Dashboard
            </NavLink>
            <NavLink to="/settings">Settings</NavLink>
          </nav>
          <SyncStatus />
        </div>
      </header>

      {error && (
        <div className="container">
          <div className="banner" data-tone="danger" role="alert">
            <p>{error.message}</p>
            {error.invalidToken && (
              <Link to="/settings" className="button small">
                Replace token
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="container">
        <NotificationCenter />
      </div>

      <main className="container main">
        <Outlet />
      </main>

      <Footer />
    </div>
  )
}

export function Footer() {
  return (
    <footer className="app-footer container">
      <p>
        Unofficial tool, not affiliated with WaniKani or Tofugu. Your token and data stay in this browser and are
        only sent to api.wanikani.com. <a href={REPO_URL}>Source on GitHub</a>
      </p>
    </footer>
  )
}
