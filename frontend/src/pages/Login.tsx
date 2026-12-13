import { useRef, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { login } from '../api'
import Logo from '../components/Logo'
import { showToast } from '../toast'

type Props = { onLoggedIn: (token: string) => void }

export default function Login({ onLoggedIn }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // The light follows the mouse over the dark panel
  function handleMove(e: MouseEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    panelRef.current?.style.setProperty('--mx', `${e.clientX - box.left}px`)
    panelRef.current?.style.setProperty('--my', `${e.clientY - box.top}px`)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const token = await login(email, password)
      onLoggedIn(token)
    } catch (err) {
      if (err instanceof TypeError) {
        setError('Cannot reach the server. Check that the backend is running.')
      } else {
        setError(err instanceof Error ? err.message : 'Something went wrong')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-2">
      <div
        ref={panelRef}
        onMouseMove={handleMove}
        className="aurora spotlight relative hidden overflow-hidden text-white lg:block"
      >
        <div className="relative flex h-full flex-col justify-between p-12">
          <Logo light />

          <div>
            <svg
              viewBox="0 0 360 80"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="mb-10 w-full max-w-md overflow-visible text-blue-300"
              style={{ filter: 'drop-shadow(0 0 6px rgb(122 203 192 / 0.7))' }}
              aria-hidden="true"
            >
              <path
                id="ecg-path"
                className="ecg-draw"
                pathLength={1}
                d="M0 44 H96 L112 12 L136 68 L152 44 H214 L226 30 L238 44 H360"
              />
              {!reduceMotion && (
                <circle r="5" fill="#d5efea" stroke="none">
                  <animateMotion dur="3.4s" begin="1.8s" repeatCount="indefinite">
                    <mpath href="#ecg-path" />
                  </animateMotion>
                </circle>
              )}
            </svg>

            <p className="text-shine max-w-sm text-3xl font-semibold leading-snug">
              Patients, visits and billing in one place.
            </p>
            <p className="mt-4 max-w-sm text-white/70">
              Sign in with the account your clinic administrator created for you.
            </p>
          </div>

          <p className="text-sm text-white/50">Demo system. Use made-up patient data only.</p>
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={handleSubmit} className="page-enter w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>

          <h1 className="mb-1 text-2xl font-semibold text-gray-900">Sign in</h1>
          <p className="mb-8 text-sm text-gray-500">Enter your email and password.</p>

          <label htmlFor="email" className="mb-1 block text-sm font-medium text-gray-700">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mb-5 w-full rounded-md border border-gray-300 px-3 py-2.5 focus:border-blue-500 focus:outline-none"
          />

          <label htmlFor="password" className="mb-1 block text-sm font-medium text-gray-700">
            Password
          </label>
          <div className="relative mb-5">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-gray-300 py-2.5 pl-3 pr-16 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute inset-y-0 right-0 px-3 text-sm text-blue-700 hover:underline"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>

          {error && (
            <p role="alert" className="mb-5 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-blue-600 py-2.5 font-medium text-white disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}