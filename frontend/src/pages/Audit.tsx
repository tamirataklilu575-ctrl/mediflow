import { useEffect, useState } from 'react'
import { listAuditLogs } from '../api'
import type { AuditEntry } from '../api'

type Props = { token: string }

const PAGE_SIZE = 50

const ACTIONS = [
  'login_success',
  'login_failed',
  'patient_registered',
  'patient_updated',
  'visits_viewed',
  'medical_history_viewed',
  'medical_history_updated',
  'records_viewed',
  'record_created',
  'record_updated',
  'prescriptions_viewed',
  'prescription_created',
  'prescription_cancelled',
  'prescription_printed',
  'appointment_booked',
  'appointment_rescheduled',
  'appointment_completed',
  'appointment_cancelled',
  'appointment_no_show',
  'schedule_updated',
  'waiting_list_added',
  'waiting_list_booked',
  'waiting_list_cancelled',
  'invoice_created',
  'invoice_cancelled',
  'payment_recorded',
  'refund_recorded',
  'expense_recorded',
  'expense_voided',
]

const actionStyle = (action: string) => {
  if (action === 'login_failed') return 'bg-red-100 text-red-700'
  if (action.endsWith('_viewed')) return 'bg-blue-100 text-blue-700'
  if (action === 'login_success') return 'bg-gray-100 text-gray-700'
  return 'bg-green-100 text-green-700'
}

function formatDate(value: string) {
  const hasZone = /(Z|[+-]\d\d:\d\d)$/.test(value)
  return new Date(hasZone ? value : value + 'Z').toLocaleString()
}

export default function Audit({ token }: Props) {
  const [action, setAction] = useState('')
  const [email, setEmail] = useState('')
  const [emailQuery, setEmailQuery] = useState('')
  const [items, setItems] = useState<AuditEntry[]>([])
  const [skip, setSkip] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Wait a little after typing before searching
  useEffect(() => {
    const timer = setTimeout(() => setEmailQuery(email), 400)
    return () => clearTimeout(timer)
  }, [email])

  // Filters changed: start again from the first page
  useEffect(() => {
    setSkip(0)
  }, [action, emailQuery])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listAuditLogs(token, { action, email: emailQuery, skip })
      .then((data) => {
        if (cancelled) return
        setItems((prev) => (skip === 0 ? data : [...prev, ...data]))
        setHasMore(data.length === PAGE_SIZE)
        setError('')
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
  }, [token, action, emailQuery, skip])

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Audit log</h2>
        <div className="flex flex-wrap gap-3">
          <select
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
          >
            <option value="">All actions</option>
            {ACTIONS.map((a) => (
              <option key={a} value={a}>
                {a.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Filter by user email"
            className="rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      <p className="mb-3 text-sm text-gray-500">
        This log can only be read. Nobody can edit or delete it.
      </p>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="overflow-x-auto rounded-xl bg-white shadow">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-gray-50 text-gray-600">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Detail</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-b last:border-0">
                <td className="whitespace-nowrap px-4 py-3">{formatDate(i.created_at)}</td>
                <td className="px-4 py-3">{i.user_email}</td>
                <td className="px-4 py-3">
                  <span
                    className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${actionStyle(i.action)}`}
                  >
                    {i.action.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-gray-600">
                  {i.target_type ? `${i.target_type}: ${i.target_id ?? '-'}` : '-'}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-blue-700">{i.detail ?? '-'}</td>
              </tr>
            ))}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                  No entries found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {loading && <p className="mt-2 text-sm text-gray-500">Loading...</p>}

      {hasMore && !loading && (
        <button
          onClick={() => setSkip((s) => s + PAGE_SIZE)}
          className="mt-4 rounded border border-gray-300 bg-white px-4 py-2 text-sm hover:bg-gray-50"
        >
          Load more
        </button>
      )}
    </div>
  )
}