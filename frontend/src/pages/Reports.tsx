import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { getDailySummary } from '../api'
import type { DailySummary } from '../api'
import { showToast } from '../toast'

type Props = { token: string }

function today() {
  return new Date().toLocaleDateString('en-CA') // YYYY-MM-DD
}

// Counts from 0 up to the real number
function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target)
      return
    }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(target * eased)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])

  return value
}

function Counter({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const shown = useCountUp(value)
  return <>{decimals > 0 ? shown.toFixed(decimals) : Math.round(shown)}</>
}

const accents = {
  teal: 'border-blue-500',
  green: 'border-green-500',
  red: 'border-red-500',
  gray: 'border-gray-400',
}

function Card({
  title,
  accent = 'teal',
  children,
}: {
  title: string
  accent?: keyof typeof accents
  children: ReactNode
}) {
  return (
    <div className={`lift rounded-xl border-t-4 bg-white p-5 shadow ${accents[accent]}`}>
      <p className="mb-2 text-sm text-gray-500">{title}</p>
      {children}
    </div>
  )
}

export default function Reports({ token }: Props) {
  const [day, setDay] = useState(today())
  const [data, setData] = useState<DailySummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!day) return
    let cancelled = false
    setLoading(true)
    getDailySummary(token, day)
      .then((d) => {
        if (!cancelled) {
          setData(d)
          setError('')
        }
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [token, day])

  const methods = data ? Object.entries(data.payments_by_method) : []

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Daily report</h2>
        <input
          type="date"
          value={day}
          onChange={(e) => setDay(e.target.value)}
          className="rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
        />
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      {!data && loading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton h-28" />
          ))}
        </div>
      )}

      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card title="New patients">
            <p className="text-3xl font-bold text-gray-900">
              <Counter value={data.patients_registered} />
            </p>
          </Card>

          <Card title="Appointments">
            <div className="flex gap-4 text-sm">
              <span>
                <strong className="text-xl text-blue-700">
                  <Counter value={data.appointments.scheduled ?? 0} />
                </strong>{' '}
                scheduled
              </span>
              <span>
                <strong className="text-xl text-green-700">
                  <Counter value={data.appointments.completed ?? 0} />
                </strong>{' '}
                completed
              </span>
              <span>
                <strong className="text-xl text-gray-600">
                  <Counter value={data.appointments.cancelled ?? 0} />
                </strong>{' '}
                cancelled
              </span>
            </div>
          </Card>

          <Card title="Invoices created">
            <p className="text-3xl font-bold text-gray-900">
              <Counter value={data.invoices_created} />
            </p>
          </Card>

          <Card title="Total billed" accent="gray">
            <p className="text-3xl font-bold text-gray-900">
              <Counter value={data.total_billed} decimals={2} />
            </p>
          </Card>

          <Card title="Payments received" accent="green">
            <p className="text-3xl font-bold text-green-700">
              <Counter value={data.payments_received} decimals={2} />
            </p>
            {methods.length > 0 && (
              <div className="mt-2 space-y-1 text-sm text-gray-600">
                {methods.map(([method, amount]) => (
                  <p key={method}>
                    {method.replace('_', ' ')}: {amount.toFixed(2)}
                  </p>
                ))}
              </div>
            )}
          </Card>

          <Card title="Outstanding balance (all time)" accent="red">
            <p className="text-3xl font-bold text-red-700">
              <Counter value={data.outstanding_balance} decimals={2} />
            </p>
          </Card>
        </div>
      )}
    </div>
  )
}