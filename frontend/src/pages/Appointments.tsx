import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  bookAppointment,
  listAppointments,
  listDoctors,
  setAppointmentStatus,
} from '../api'
import type { Appointment, User } from '../api'
import { showToast } from '../toast'

type Props = { token: string; user: User }

const inputClass =
  'w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none'

const statusStyle: Record<Appointment['status'], string> = {
  scheduled: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-200 text-gray-600',
}

function today() {
  return new Date().toLocaleDateString('en-CA') // YYYY-MM-DD
}

export default function Appointments({ token, user }: Props) {
  const [day, setDay] = useState(today())
  const [items, setItems] = useState<Appointment[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [refresh, setRefresh] = useState(0)

  const [doctors, setDoctors] = useState<User[]>([])
  const [showForm, setShowForm] = useState(false)
  const [patientId, setPatientId] = useState('')
  const [doctorEmail, setDoctorEmail] = useState('')
  const [startTime, setStartTime] = useState('')
  const [duration, setDuration] = useState(30)
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const canBook = user.role === 'admin' || user.role === 'receptionist'
  const canComplete = user.role === 'admin' || user.role === 'doctor'

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listAppointments(token, day)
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
  }, [token, day, refresh])

  useEffect(() => {
    if (!canBook) return
    listDoctors(token)
      .then((d) => {
        setDoctors(d)
        setDoctorEmail((prev) => prev || d[0]?.email || '')
      })
      .catch(() => {})
  }, [token, canBook])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      await bookAppointment(token, {
        patient_id: patientId.trim(),
        doctor_email: doctorEmail,
        start_time: startTime,
        duration_minutes: duration,
        reason: reason.trim() || null,
      })
      setShowForm(false)
      setPatientId('')
      setReason('')
      setDay(startTime.slice(0, 10))
      setStartTime('')
      showToast('Appointment booked')
      setRefresh((r) => r + 1)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  async function changeStatus(id: string, status: 'completed' | 'cancelled') {
    if (status === 'cancelled' && !window.confirm('Cancel this appointment?')) return
    try {
      await setAppointmentStatus(token, id, status)
      showToast(status === 'completed' ? 'Appointment completed' : 'Appointment cancelled')
      setRefresh((r) => r + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Appointments</h2>
        <div className="flex items-center gap-3">
          <input
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className="rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
          />
          {canBook && (
            <button
              onClick={() => setShowForm((s) => !s)}
              className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              {showForm ? 'Close' : '+ Book appointment'}
            </button>
          )}
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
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
              required
              className={inputClass}
              value={doctorEmail}
              onChange={(e) => setDoctorEmail(e.target.value)}
            >
              {doctors.length === 0 && <option value="">No doctors found</option>}
              {doctors.map((d) => (
                <option key={d.id} value={d.email}>
                  {d.full_name} ({d.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Date and time</label>
            <input
              required
              type="datetime-local"
              className={inputClass}
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Duration</label>
            <select
              className={inputClass}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
            >
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={45}>45 minutes</option>
              <option value={60}>60 minutes</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium text-gray-700">Reason (optional)</label>
            <input
              className={inputClass}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          {formError && <p className="text-sm text-red-600 sm:col-span-2">{formError}</p>}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Book'}
            </button>
          </div>
        </form>
      )}

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="overflow-x-auto rounded-xl bg-white shadow">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-gray-50 text-gray-600">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Doctor</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id} className="border-b last:border-0">
                <td className="px-4 py-3 whitespace-nowrap">
                  {a.start_time.slice(11, 16)} - {a.end_time.slice(11, 16)}
                </td>
                <td className="px-4 py-3 font-mono text-blue-700">{a.patient_id}</td>
                <td className="px-4 py-3">{a.doctor_email}</td>
                <td className="px-4 py-3">{a.reason ?? '-'}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${statusStyle[a.status]}`}
                  >
                    {a.status}
                  </span>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-right">
                  {a.status === 'scheduled' && (
                    <>
                      {canComplete && (
                        <button
                          onClick={() => changeStatus(a.id, 'completed')}
                          className="mr-2 rounded border border-green-600 px-2 py-1 text-xs text-green-700 hover:bg-green-50"
                        >
                          Complete
                        </button>
                      )}
                      <button
                        onClick={() => changeStatus(a.id, 'cancelled')}
                        className="rounded border border-red-500 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-gray-500">
                  No appointments on this day. Pick another date, or book one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {loading && <p className="mt-2 text-sm text-gray-500">Loading...</p>}
    </div>
  )
}