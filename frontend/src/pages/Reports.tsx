import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { getDailySummary } from '../api'
import type { DailySummary } from '../api'

type Props = { token: string }

const money = (n: number) => n.toFixed(2)

function today() {
  return new Date().toLocaleDateString('en-CA') // YYYY-MM-DD
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-white p-5 shadow">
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
      {loading && <p className="mb-2 text-sm text-gray-500">Loading...</p>}

      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card title="New patients">
            <p className="text-3xl font-bold text-gray-900">{data.patients_registered}</p>
          </Card>

          <Card title="Appointments">
            <div className="flex gap-4 text-sm">
              <span>
                <strong className="text-xl text-blue-700">{data.appointments.scheduled ?? 0}</strong>{' '}
                scheduled
              </span>
              <span>
                <strong className="text-xl text-green-700">{data.appointments.completed ?? 0}</strong>{' '}
                completed
              </span>
              <span>
                <strong className="text-xl text-gray-600">{data.appointments.cancelled ?? 0}</strong>{' '}
                cancelled
              </span>
            </div>
          </Card>

          <Card title="Invoices created">
            <p className="text-3xl font-bold text-gray-900">{data.invoices_created}</p>
          </Card>

          <Card title="Total billed">
            <p className="text-3xl font-bold text-gray-900">{money(data.total_billed)}</p>
          </Card>

          <Card title="Payments received">
            <p className="text-3xl font-bold text-green-700">{money(data.payments_received)}</p>
            {methods.length > 0 && (
              <div className="mt-2 space-y-1 text-sm text-gray-600">
                {methods.map(([method, amount]) => (
                  <p key={method}>
                    {method.replace('_', ' ')}: {money(amount)}
                  </p>
                ))}
              </div>
            )}
          </Card>

          <Card title="Outstanding balance (all time)">
            <p className="text-3xl font-bold text-red-700">{money(data.outstanding_balance)}</p>
          </Card>
        </div>
      )}
    </div>
  )
}