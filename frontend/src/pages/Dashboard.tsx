import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { getDashboard } from '../api'
import type { DayCount, Dashboard as DashboardData, ScheduleItem, User } from '../api'
import Counter from '../components/Counter'

export type Target = 'patients' | 'appointments' | 'waiting' | 'billing' | 'records' | 'schedules'

type Props = { token: string; user: User; onGo: (page: Target) => void }

const statusStyle: Record<ScheduleItem['status'], string> = {
  scheduled: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-200 text-gray-600',
  no_show: 'bg-orange-100 text-orange-700',
}

const PARTS = [
  { key: 'scheduled', label: 'Scheduled', color: '#1f9487' },
  { key: 'completed', label: 'Completed', color: '#16a34a' },
  { key: 'no_show', label: 'No-show', color: '#ea8a1f' },
  { key: 'cancelled', label: 'Cancelled', color: '#94a3a1' },
]

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-white/10 p-4 ring-1 ring-white/15">
      <p className="mb-1 text-sm text-white/70">{label}</p>
      <div className="text-3xl font-semibold text-white">{children}</div>
    </div>
  )
}

function Spark({ week }: { week: DayCount[] }) {
  const max = Math.max(1, ...week.map((w) => w.count))
  return (
    <div className="mt-2 flex h-8 items-end gap-1" aria-hidden="true">
      {week.map((w) => (
        <span
          key={w.day}
          className="w-2 rounded-sm bg-blue-300/70"
          style={{ height: `${Math.max(10, (w.count / max) * 100)}%` }}
        />
      ))}
    </div>
  )
}

function Donut({ counts }: { counts: Record<string, number> }) {
  const total = PARTS.reduce((sum, p) => sum + (counts[p.key] ?? 0), 0)
  const r = 48
  const c = 2 * Math.PI * r
  let offset = 0

  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg
        viewBox="0 0 120 120"
        width="140"
        height="140"
        role="img"
        aria-label={`${total} appointments today`}
      >
        <circle cx="60" cy="60" r={r} fill="none" stroke="#e1e8e6" strokeWidth="14" />
        {total > 0 &&
          PARTS.map((p) => {
            const n = counts[p.key] ?? 0
            if (n === 0) return null
            const len = (n / total) * c
            const segment = (
              <circle
                key={p.key}
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke={p.color}
                strokeWidth="14"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 60 60)"
              />
            )
            offset += len
            return segment
          })}
        <text x="60" y="60" textAnchor="middle" fontSize="24" fontWeight="700" fill="#111a19">
          {total}
        </text>
        <text x="60" y="76" textAnchor="middle" fontSize="10" fill="#5b6b69">
          today
        </text>
      </svg>
      <ul className="space-y-1 text-sm">
        {PARTS.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-sm"
              style={{ background: p.color }}
              aria-hidden="true"
            />
            <span className="w-24 text-gray-600">{p.label}</span>
            <strong className="text-gray-900">{counts[p.key] ?? 0}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

function WeekBars({ week }: { week: DayCount[] }) {
  const max = Math.max(1, ...week.map((w) => w.count))
  return (
    <div className="flex h-36 items-end gap-2">
      {week.map((w) => {
        const [y, m, d] = w.day.split('-').map(Number)
        const label = new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short' })
        return (
          <div key={w.day} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-xs font-medium text-gray-700">{w.count}</span>
            <div className="flex w-full flex-1 items-end">
              <div
                className="w-full rounded-t bg-blue-500"
                style={{ height: `${Math.max(4, (w.count / max) * 100)}%` }}
                title={`${w.day}: ${w.count}`}
              />
            </div>
            <span className="text-xs text-gray-500">{label}</span>
          </div>
        )
      })}
    </div>
  )
}

export default function DashboardPage({ token, user, onGo }: Props) {
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    function load() {
      getDashboard(token)
        .then((d) => {
          if (!cancelled) {
            setData(d)
            setError('')
          }
        })
        .catch((e: Error) => {
          if (!cancelled) setError(e.message)
        })
    }
    load()
    const timer = window.setInterval(load, 60000) // refreshes itself every minute
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [token])

  const isDoctor = user.role === 'doctor'
  const firstName = user.full_name.split(' ')[0]
  const dateText = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const actions: { label: string; target: Target }[] = isDoctor
    ? [
        { label: 'Medical records', target: 'records' },
        { label: 'My schedule', target: 'schedules' },
        { label: 'Appointments', target: 'appointments' },
      ]
    : [
        { label: 'Register patient', target: 'patients' },
        { label: 'Book appointment', target: 'appointments' },
        { label: 'Waiting list', target: 'waiting' },
        { label: 'Billing', target: 'billing' },
      ]

  const counts = data?.appointments ?? {}
  const active = (counts.scheduled ?? 0) + (counts.completed ?? 0) + (counts.no_show ?? 0)
  const nextUp = data?.schedule.find((s) => s.status === 'scheduled')

  return (
    <div>
      <div className="mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-ink via-blue-900 to-blue-800 p-6 text-white shadow-lg sm:p-8">
        <h2 className="text-2xl font-semibold sm:text-3xl">
          {greeting()}, {firstName}
        </h2>
        <p className="mt-1 text-white/70">{dateText}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          {actions.map((a) => (
            <button
              key={a.target}
              onClick={() => onGo(a.target)}
              className="rounded-md border border-white/25 px-3 py-1.5 text-sm hover:bg-white/10"
            >
              {a.label}
            </button>
          ))}
        </div>

        {error && <p className="mt-4 text-sm text-red-200">{error}</p>}

        {!data && !error && (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-white/10" />
            ))}
          </div>
        )}

        {data && (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label={isDoctor ? 'My appointments today' : 'Appointments today'}>
              <Counter value={active} />
              <Spark week={data.week} />
            </Tile>

            {isDoctor ? (
              <>
                <Tile label="Still to see">
                  <Counter value={counts.scheduled ?? 0} />
                </Tile>
                <Tile label="Completed">
                  <Counter value={counts.completed ?? 0} />
                </Tile>
                <Tile label="Next up">
                  {nextUp ? nextUp.start_time.slice(11, 16) : '-'}
                </Tile>
              </>
            ) : (
              <>
                <Tile label="New patients today">
                  <Counter value={data.patients_registered_today ?? 0} />
                </Tile>
                <Tile label="Waiting list">
                  <Counter value={data.waiting_count ?? 0} />
                </Tile>
                {data.net_revenue_today !== null ? (
                  <Tile label="Net revenue today (ETB)">
                    <Counter value={data.net_revenue_today} decimals={2} />
                  </Tile>
                ) : (
                  <Tile label="Still owed (ETB)">
                    <Counter value={data.outstanding_balance ?? 0} decimals={2} />
                  </Tile>
                )}
              </>
            )}
          </div>
        )}

        {data && !isDoctor && data.net_revenue_today !== null && (
          <p className="mt-4 text-sm text-white/70">
            Still owed on unpaid invoices:{' '}
            <strong className="text-white">{(data.outstanding_balance ?? 0).toFixed(2)} ETB</strong>
          </p>
        )}
      </div>

      {data && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lift rounded-xl bg-white p-5 shadow">
            <p className="mb-3 text-sm font-semibold text-gray-700">Today by status</p>
            <Donut counts={counts} />
          </div>

          <div className="lift rounded-xl bg-white p-5 shadow lg:col-span-2">
            <p className="mb-3 text-sm font-semibold text-gray-700">
              Appointments in the next 7 days
            </p>
            <WeekBars week={data.week} />
          </div>

          <div className="rounded-xl bg-white p-5 shadow lg:col-span-3">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold text-gray-700">Today&rsquo;s schedule</p>
              <button
                onClick={() => onGo('appointments')}
                className="text-sm text-blue-700 hover:underline"
              >
                Open appointments
              </button>
            </div>

            {data.schedule.length === 0 && (
              <p className="py-6 text-center text-gray-500">
                No appointments today.{' '}
                {!isDoctor && 'Book one from the Appointments page.'}
              </p>
            )}

            <ul className="divide-y">
              {data.schedule.map((s) => (
                <li
                  key={s.id}
                  className={`flex flex-wrap items-center gap-x-4 gap-y-1 py-3 ${
                    s.status === 'cancelled' ? 'opacity-50' : ''
                  }`}
                >
                  <span className="w-28 shrink-0 font-medium text-gray-900">
                    {s.start_time.slice(11, 16)} - {s.end_time.slice(11, 16)}
                  </span>
                  <span className="min-w-40 flex-1">
                    <span className="text-gray-900">{s.patient_name ?? s.patient_id}</span>{' '}
                    <span className="font-mono text-sm text-blue-700">{s.patient_id}</span>
                    {s.reason && <span className="block text-sm text-gray-500">{s.reason}</span>}
                  </span>
                  {!isDoctor && <span className="text-sm text-gray-500">{s.doctor_email}</span>}
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${statusStyle[s.status]}`}
                  >
                    {s.status.replace('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}