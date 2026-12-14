import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { addWaiting, listDoctors, listWaiting, setWaitingStatus } from '../api'
import type { User, WaitingEntry } from '../api'
import { showToast } from '../toast'

type Props = { token: string }

const inputClass =
  'w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none'

const statusStyle: Record<WaitingEntry['status'], string> = {
  waiting: 'bg-yellow-100 text-yellow-800',
  booked: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-200 text-gray-600',
}

function formatWhen(value: string) {
  const hasZone = /(Z|[+-]\d\d:\d\d)$/.test(value)
  return new Date(hasZone ? value : value + 'Z').toLocaleString()
}

export default function Waiting({ token }: Props) {
  const [status, setStatus] = useState<'waiting' | 'booked' | 'cancelled'>('waiting')
  const [items, setItems] = useState<WaitingEntry[]>([])
  const [doctors, setDoctors] = useState<User[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  const [showForm, setShowForm] = useState(false)
  const [patientId, setPatientId] = useState('')
  const [doctorEmail, setDoctorEmail] = useState('')
  const [preferredDate, setPreferredDate] = useState('')
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    listDoctors(token)
      .then(setDoctors)
      .catch(() => {})
  }, [token])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listWaiting(token, status)
      .then((data) => {
        if (!cancelled) {
          setItems(data)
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
  }, [token, status, refresh])

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      await addWaiting(token, {
        patient_id: patientId.trim(),
        doctor_email: doctorEmail || null,
        preferred_date: preferredDate || null,
        note: note.trim() || null,
      })
      showToast('Added to the waiting list')
      setShowForm(false)
      setPatientId('')
      setDoctorEmail('')
      setPreferredDate('')
      setNote('')
      setStatus('waiting')
      setRefresh((r) => r + 1)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  async function close(id: string, next: 'booked' | 'cancelled') {
    if (next === 'cancelled' && !window.confirm('Remove this patient from the waiting list?')) {
      return
    }
    try {
      await setWaitingStatus(token, id, next)
      showToast(next === 'booked' ? 'Marked as booked' : 'Removed from the waiting list')
      setRefresh((r) => r + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Waiting list</h2>
        <div className="flex gap-3">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'waiting' | 'booked' | 'cancelled')}
            aria-label="Show"
            className="rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
          >
            <option value="waiting">Waiting</option>
            <option value="booked">Booked</option>
            <option value="cancelled">Removed</option>
          </select>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            {showForm ? 'Close' : '+ Add patient'}
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="mb-6 grid gap-4 rounded-xl bg-white p-6 shadow sm:grid-cols-2"
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Patient ID (example: MF-000001)
            </label>
            <input
              required
              className={inputClass}
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Doctor</label>
            <select
              className={inputClass}
              value={doctorEmail}
              onChange={(e) => setDoctorEmail(e.target.value)}
            >
              <option value="">Any doctor</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.email}>
                  {d.full_name} ({d.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Preferred date (optional)
            </label>
            <input
              type="date"
              className={inputClass}
              value={preferredDate}
              onChange={(e) => setPreferredDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Note (optional)</label>
            <input
              className={inputClass}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {formError && <p className="text-sm text-red-600 sm:col-span-2">{formError}</p>}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-5 py-2 font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Add to list'}
            </button>
          </div>
        </form>
      )}

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="overflow-x-auto rounded-xl bg-white shadow">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-gray-50 text-gray-600">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Doctor</th>
              <th className="px-4 py-3">Preferred date</th>
              <th className="px-4 py-3">Note</th>
              <th className="px-4 py-3">Added</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((w, i) => (
              <tr key={w.id} className="border-b last:border-0">
                <td className="px-4 py-3">{i + 1}</td>
                <td className="px-4 py-3 font-mono text-blue-700">{w.patient_id}</td>
                <td className="px-4 py-3">{w.doctor_email ?? 'Any doctor'}</td>
                <td className="px-4 py-3">{w.preferred_date ?? '-'}</td>
                <td className="px-4 py-3">{w.note ?? '-'}</td>
                <td className="whitespace-nowrap px-4 py-3">{formatWhen(w.created_at)}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${statusStyle[w.status]}`}
                  >
                    {w.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {w.status === 'waiting' && (
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        onClick={() => close(w.id, 'booked')}
                        className="rounded border border-green-600 px-2 py-1 text-xs text-green-700 hover:bg-green-50"
                      >
                        Mark booked
                      </button>
                      <button
                        onClick={() => close(w.id, 'cancelled')}
                        className="rounded border border-red-500 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-gray-500">
                  {status === 'waiting'
                    ? 'Nobody is waiting. Add a patient who needs the next free slot.'
                    : 'Nothing here yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {loading && <p className="mt-2 text-sm text-gray-500">Loading...</p>}
      <p className="mt-3 text-xs text-gray-500">
        The patient who has waited longest is at the top.
      </p>
    </div>
  )
}