import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { getDailySummary, getMonthlySummary } from '../api'
import type { DailySummary, DayPoint, MonthlySummary } from '../api'

type Props = { token: string }

const money = (n: number) => n.toFixed(2)
const todayText = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD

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
  orange: 'border-orange-500',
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

function Skeletons() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="skeleton h-28" />
      ))}
    </div>
  )
}

/* ---------------- Daily ---------------- */

function DailyView({ token }: Props) {
  const [day, setDay] = useState(todayText())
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
      <div className="mb-4">
        <input
          type="date"
          value={day}
          onChange={(e) => setDay(e.target.value)}
          aria-label="Day"
          className="rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
        />
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {!data && loading && <Skeletons />}

      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card title="New patients">
            <p className="text-3xl font-bold text-gray-900">
              <Counter value={data.patients_registered} />
            </p>
          </Card>

          <Card title="Appointments">
            <div className="flex flex-wrap gap-4 text-sm">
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
              <span>
                <strong className="text-xl text-orange-700">
                  <Counter value={data.appointments.no_show ?? 0} />
                </strong>{' '}
                no-show
              </span>
            </div>
          </Card>

          <Card title="Invoices created">
            <p className="text-3xl font-bold text-gray-900">
              <Counter value={data.invoices_created} />
            </p>
          </Card>

          <Card title="Total billed (ETB)" accent="gray">
            <p className="text-3xl font-bold text-gray-900">
              <Counter value={data.total_billed} decimals={2} />
            </p>
          </Card>

          <Card title="Payments received (ETB)" accent="green">
            <p className="text-3xl font-bold text-green-700">
              <Counter value={data.payments_received} decimals={2} />
            </p>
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

          <Card title="Refunds (ETB)" accent="orange">
            <p className="text-3xl font-bold text-orange-700">
              <Counter value={data.refunds_total} decimals={2} />
            </p>
          </Card>

          <Card title="Net revenue (ETB)" accent="teal">
            <p className="text-3xl font-bold text-gray-900">
              <Counter value={data.net_revenue} decimals={2} />
            </p>
          </Card>

          <Card title="Expenses (ETB)" accent="orange">
            <p className="text-3xl font-bold text-orange-700">
              <Counter value={data.expenses_total} decimals={2} />
            </p>
          </Card>

          <Card title="Outstanding balance, all time (ETB)" accent="red">
            <p className="text-3xl font-bold text-red-700">
              <Counter value={data.outstanding_balance} decimals={2} />
            </p>
          </Card>
        </div>
      )}
    </div>
  )
}

/* ---------------- Monthly ---------------- */

function DailyChart({ points }: { points: DayPoint[] }) {
  const width = 800
  const height = 230
  const padLeft = 52
  const padRight = 8
  const padTop = 10
  const padBottom = 26
  const innerW = width - padLeft - padRight
  const innerH = height - padTop - padBottom

  const max = Math.max(1, ...points.flatMap((p) => [p.collected, p.expenses]))
  const band = innerW / Math.max(points.length, 1)
  const barW = Math.max(2, band * 0.36)
  const scale = (v: number) => (v / max) * innerH
  const labelEvery = points.length > 16 ? 5 : 1

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Money collected and expenses for each day of the month"
      className="w-full"
    >
      {[0, 0.5, 1].map((t) => {
        const y = padTop + innerH - innerH * t
        return (
          <g key={t}>
            <line x1={padLeft} x2={width - padRight} y1={y} y2={y} stroke="#e1e8e6" />
            <text x={padLeft - 6} y={y + 4} textAnchor="end" fontSize="11" fill="#5b6b69">
              {Math.round(max * t)}
            </text>
          </g>
        )
      })}

      {points.map((p, i) => {
        const x = padLeft + band * i + band / 2
        const collectedH = scale(p.collected)
        const expensesH = scale(p.expenses)
        return (
          <g key={p.day}>
            <title>{`${p.day}: collected ${money(p.collected)}, expenses ${money(p.expenses)}`}</title>
            <rect
              x={x - barW - 1}
              y={padTop + innerH - collectedH}
              width={barW}
              height={collectedH}
              fill="#0f7a70"
              rx="1"
            />
            <rect
              x={x + 1}
              y={padTop + innerH - expensesH}
              width={barW}
              height={expensesH}
              fill="#ea8a1f"
              rx="1"
            />
            {i % labelEvery === 0 && (
              <text x={x} y={height - 8} textAnchor="middle" fontSize="11" fill="#5b6b69">
                {p.day.slice(8, 10)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

function MonthlyView({ token }: Props) {
  const [month, setMonth] = useState(todayText().slice(0, 7))
  const [data, setData] = useState<MonthlySummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!month) return
    let cancelled = false
    setLoading(true)
    getMonthlySummary(token, month)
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
  }, [token, month])

  return (
    <div>
      <div className="mb-4">
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          aria-label="Month"
          className="rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
        />
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {!data && loading && <Skeletons />}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card title="Collected (ETB)" accent="green">
              <p className="text-3xl font-bold text-green-700">
                <Counter value={data.collected} decimals={2} />
              </p>
            </Card>
            <Card title="Refunded (ETB)" accent="orange">
              <p className="text-3xl font-bold text-orange-700">
                <Counter value={data.refunded} decimals={2} />
              </p>
            </Card>
            <Card title="Net revenue (ETB)" accent="teal">
              <p className="text-3xl font-bold text-gray-900">
                <Counter value={data.net_revenue} decimals={2} />
              </p>
            </Card>
            <Card title="Expenses (ETB)" accent="orange">
              <p className="text-3xl font-bold text-orange-700">
                <Counter value={data.expenses_total} decimals={2} />
              </p>
            </Card>
            <Card title="Profit (ETB)" accent={data.profit >= 0 ? 'green' : 'red'}>
              <p
                className={`text-3xl font-bold ${data.profit >= 0 ? 'text-green-700' : 'text-red-700'}`}
              >
                {data.profit < 0 ? '-' : ''}
                <Counter value={Math.abs(data.profit)} decimals={2} />
              </p>
            </Card>
            <Card title="Billed this month (ETB)" accent="gray">
              <p className="text-3xl font-bold text-gray-900">
                <Counter value={data.total_billed} decimals={2} />
              </p>
              <p className="mt-1 text-sm text-gray-500">{data.invoices_created} invoices</p>
            </Card>
          </div>

          <div className="mt-4 rounded-xl bg-white p-5 shadow">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-gray-700">Money collected and expenses per day</p>
              <div className="flex gap-4 text-xs text-gray-600">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: '#0f7a70' }} />
                  Collected
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: '#ea8a1f' }} />
                  Expenses
                </span>
              </div>
            </div>
            <DailyChart points={data.daily} />

            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-blue-700">Show the daily figures</summary>
              <div className="mt-2 max-h-72 overflow-y-auto">
                <table className="w-full text-left">
                  <thead className="border-b text-gray-500">
                    <tr>
                      <th className="py-1">Day</th>
                      <th className="py-1">Collected</th>
                      <th className="py-1">Refunded</th>
                      <th className="py-1">Expenses</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.daily.map((p) => (
                      <tr key={p.day} className="border-b last:border-0">
                        <td className="py-1">{p.day}</td>
                        <td className="py-1">{money(p.collected)}</td>
                        <td className="py-1">{money(p.refunded)}</td>
                        <td className="py-1">{money(p.expenses)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Card title="Net money by payment method (ETB)" accent="green">
              {Object.keys(data.payments_by_method).length === 0 ? (
                <p className="text-sm text-gray-400">No payments this month</p>
              ) : (
                <div className="space-y-1 text-sm">
                  {Object.entries(data.payments_by_method).map(([m, v]) => (
                    <p key={m} className="flex justify-between">
                      <span className="capitalize">{m.replace('_', ' ')}</span>
                      <span>{money(v)}</span>
                    </p>
                  ))}
                </div>
              )}
            </Card>
            <Card title="Expenses by category (ETB)" accent="orange">
              {Object.keys(data.expenses_by_category).length === 0 ? (
                <p className="text-sm text-gray-400">No expenses this month</p>
              ) : (
                <div className="space-y-1 text-sm">
                  {Object.entries(data.expenses_by_category).map(([c, v]) => (
                    <p key={c} className="flex justify-between">
                      <span className="capitalize">{c}</span>
                      <span>{money(v)}</span>
                    </p>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <p className="mt-3 text-sm text-gray-600">
            Money still owed on all unpaid invoices:{' '}
            <strong className="text-red-700">{money(data.outstanding_balance)} ETB</strong>
          </p>
        </>
      )}
    </div>
  )
}

/* ---------------- Page ---------------- */

export default function Reports({ token }: Props) {
  const [tab, setTab] = useState<'daily' | 'monthly'>('daily')

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Reports</h2>
        <div className="flex overflow-hidden rounded border border-gray-300 bg-white text-sm">
          {(['daily', 'monthly'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={`px-4 py-2 capitalize ${
                tab === t ? 'bg-blue-50 font-medium text-blue-700' : 'text-gray-600'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'daily' ? <DailyView token={token} /> : <MonthlyView token={token} />}
    </div>
  )
}