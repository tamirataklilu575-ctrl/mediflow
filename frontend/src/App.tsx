import { useEffect, useState } from 'react'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Patients from './pages/Patients'
import Appointments from './pages/Appointments'
import Schedules from './pages/Schedules'
import Waiting from './pages/Waiting'
import Records from './pages/Records'
import Billing from './pages/Billing'
import Expenses from './pages/Expenses'
import Reports from './pages/Reports'
import Users from './pages/Users'
import Audit from './pages/Audit'
import Logo from './components/Logo'
import ToastHost from './components/ToastHost'
import { labelTables } from './tableLabels'
import { getMe } from './api'
import type { User } from './api'

type Page =
  | 'dashboard'
  | 'patients'
  | 'appointments'
  | 'schedules'
  | 'waiting'
  | 'records'
  | 'billing'
  | 'expenses'
  | 'reports'
  | 'users'
  | 'audit'

export default function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem('token'),
  )
  const [user, setUser] = useState<User | null>(null)
  const [page, setPage] = useState<Page>('dashboard')
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!token) return
    getMe(token)
      .then(setUser)
      .catch(() => {
        localStorage.removeItem('token')
        setToken(null)
      })
  }, [token])

  // Keeps the phone layout of tables up to date whenever a page changes
  useEffect(() => {
    if (!user) return
    const main = document.querySelector('main')
    if (!main) return
    labelTables(main)
    const observer = new MutationObserver(() => labelTables(main))
    observer.observe(main, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [user])

  function handleLoggedIn(newToken: string) {
    localStorage.setItem('token', newToken)
    setToken(newToken)
  }

  function logout() {
    localStorage.removeItem('token')
    setToken(null)
    setUser(null)
    setPage('dashboard')
    setMenuOpen(false)
  }

  function go(next: Page) {
    setPage(next)
    setMenuOpen(false)
  }

  if (!token) return <Login onLoggedIn={handleLoggedIn} />

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink">
        <div className="animate-pulse">
          <Logo light />
        </div>
      </div>
    )
  }

  const isAdmin = user.role === 'admin'
  const isDoctor = user.role === 'doctor'
  const isReception = user.role === 'receptionist'
  const canSeeRecords = isDoctor || isAdmin
  const canSeeBilling = isAdmin || isReception
  const canSeeSchedules = isAdmin || isDoctor
  const canSeeWaiting = isAdmin || isReception

  const tabs: { id: Page; label: string }[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'patients', label: 'Patients' },
    { id: 'appointments', label: 'Appointments' },
    ...(canSeeSchedules ? [{ id: 'schedules' as Page, label: 'Schedules' }] : []),
    ...(canSeeWaiting ? [{ id: 'waiting' as Page, label: 'Waiting list' }] : []),
    ...(canSeeRecords ? [{ id: 'records' as Page, label: 'Medical records' }] : []),
    ...(canSeeBilling ? [{ id: 'billing' as Page, label: 'Billing' }] : []),
    ...(isAdmin ? [{ id: 'expenses' as Page, label: 'Expenses' }] : []),
    ...(isAdmin ? [{ id: 'reports' as Page, label: 'Reports' }] : []),
    ...(isAdmin ? [{ id: 'users' as Page, label: 'Staff' }] : []),
    ...(isAdmin ? [{ id: 'audit' as Page, label: 'Audit log' }] : []),
  ]

  return (
    <div className="min-h-screen lg:pl-60">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-ink px-4 py-3 text-white lg:hidden">
        <Logo light />
        <button
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          className="rounded p-2 hover:bg-white/10"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      </header>

      {menuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-ink text-white transition-transform duration-200 lg:translate-x-0 ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-5">
          <Logo light />
        </div>

        <nav className="flex-1 overflow-y-auto py-2" aria-label="Main menu">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => go(t.id)}
              aria-current={page === t.id ? 'page' : undefined}
              className={`block w-full border-l-4 px-5 py-3 text-left text-sm font-medium transition-colors ${
                page === t.id
                  ? 'border-blue-300 bg-gradient-to-r from-white/20 to-transparent text-white'
                  : 'border-transparent text-white/70 hover:bg-white/5 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="border-t border-white/10 p-4">
          <p className="truncate text-sm font-medium">{user.full_name}</p>
          <p className="mb-3 text-xs capitalize text-white/60">{user.role}</p>
          <button
            onClick={logout}
            className="w-full rounded-md border border-white/25 px-3 py-2 text-sm hover:bg-white/10"
          >
            Log out
          </button>
        </div>
      </aside>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
        <div key={page} className="page-enter">
          {page === 'dashboard' && <Dashboard token={token} user={user} onGo={go} />}
          {page === 'patients' && <Patients token={token} user={user} />}
          {page === 'appointments' && <Appointments token={token} user={user} />}
          {page === 'schedules' && canSeeSchedules && <Schedules token={token} user={user} />}
          {page === 'waiting' && canSeeWaiting && <Waiting token={token} />}
          {page === 'records' && canSeeRecords && <Records token={token} user={user} />}
          {page === 'billing' && canSeeBilling && <Billing token={token} user={user} />}
          {page === 'expenses' && isAdmin && <Expenses token={token} />}
          {page === 'reports' && isAdmin && <Reports token={token} />}
          {page === 'users' && isAdmin && <Users token={token} user={user} />}
          {page === 'audit' && isAdmin && <Audit token={token} />}
        </div>
      </main>

      <ToastHost />
    </div>
  )
}