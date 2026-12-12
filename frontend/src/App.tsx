import { useEffect, useState } from 'react'
import Login from './pages/Login'
import Patients from './pages/Patients'
import Appointments from './pages/Appointments'
import { getMe } from './api'
import type { User } from './api'

type Page = 'patients' | 'appointments'

export default function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem('token'),
  )
  const [user, setUser] = useState<User | null>(null)
  const [page, setPage] = useState<Page>('patients')

  useEffect(() => {
    if (!token) return
    getMe(token)
      .then(setUser)
      .catch(() => {
        localStorage.removeItem('token')
        setToken(null)
      })
  }, [token])

  function handleLoggedIn(newToken: string) {
    localStorage.setItem('token', newToken)
    setToken(newToken)
  }

  function logout() {
    localStorage.removeItem('token')
    setToken(null)
    setUser(null)
    setPage('patients')
  }

  if (!token) return <Login onLoggedIn={handleLoggedIn} />

  if (!user) {
    return <p className="p-8 text-gray-500">Loading...</p>
  }

  const tabs: { id: Page; label: string }[] = [
    { id: 'patients', label: 'Patients' },
    { id: 'appointments', label: 'Appointments' },
  ]

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="flex items-center justify-between px-6 py-4">
          <h1 className="text-xl font-bold text-blue-600">MediFlow</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-700">
              {user.full_name}{' '}
              <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                {user.role}
              </span>
            </span>
            <button
              onClick={logout}
              className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
            >
              Logout
            </button>
          </div>
        </div>
        <nav className="flex gap-1 px-6">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setPage(t.id)}
              className={`border-b-2 px-4 py-2 text-sm font-medium ${
                page === t.id
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="p-6">
        {page === 'patients' && <Patients token={token} user={user} />}
        {page === 'appointments' && <Appointments token={token} user={user} />}
      </main>
    </div>
  )
}