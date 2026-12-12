import { useEffect, useState } from 'react'
import Login from './pages/Login'
import { getMe } from './api'
import type { User } from './api'
import Patients from './pages/Patients'

export default function App() {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem('token'),
  )
  const [user, setUser] = useState<User | null>(null)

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
  }

  if (!token) return <Login onLoggedIn={handleLoggedIn} />

  if (!user) {
    return <p className="p-8 text-gray-500">Loading...</p>
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="flex items-center justify-between bg-white px-6 py-4 shadow">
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
      </header>

      <main className="p-6">
              <Patients token={token} user={user} />
      </main>
    </div>
  )
}