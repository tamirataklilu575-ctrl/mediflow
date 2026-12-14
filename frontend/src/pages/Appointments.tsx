import { Fragment, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  bookAppointment,
  getSchedule,
  getSlots,
  listAppointmentsRange,
  listDoctors,
  rescheduleAppointment,
  setAppointmentStatus,
} from '../api'
import type { Appointment, Slot, User } from '../api'
import { showToast } from '../toast'

type Props = { token: string; user: User }

const inputClass =
  'w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none'

const statusStyle: Record<Appointment['status'], string> = {
  scheduled: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-200 text-gray-600',
  no_show: 'bg-orange-100 text-orange-700',
}

const statusLabel = (s: string) => s.replace('_', ' ')

// ---- Date helpers (dates are plain "YYYY-MM-DD" text) ----
function fmt(d: Date) {
  return d.toLocaleDateString('en-CA')
}
function parse(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}
function addDays(day: string, n: number) {
  const d = parse(day)
  d.setDate(d.getDate() + n)
  return fmt(d)
}
function mondayOf(day: string) {
  const d = parse(day)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return fmt(d)
}
function today() {
  return fmt(new Date())
}

/* ---------------- Free time picker ---------------- */

type PickerProps = {
  token: string
  doctorEmail: string
  day: string
  onChange: (start: string, minutes: number) => void
}

function SlotPicker({ token, doctorEmail, day, onChange }: PickerProps) {
  const [mode, setMode] = useState<'loading' | 'slots' | 'manual'>('loading')
  const [slots, setSlots] = useState<Slot[]>([])
  const [slotMinutes, setSlotMinutes] = useState(30)
  const [selected, setSelected] = useState('')
  const [manualTime, setManualTime] = useState('')
  const [manualMinutes, setManualMinutes] = useState(30)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!doctorEmail || !day) return
    let cancelled = false
    setMode('loading')
    setSelected('')
    setManualTime('')
    setError('')
    Promise.all([getSchedule(token, doctorEmail), getSlots(token, doctorEmail, day)])
      .then(([schedule, free]) => {
        if (cancelled) return
        setSlotMinutes(schedule.slot_minutes)
        setSlots(free)
        setMode(schedule.blocks.length > 0 ? 'slots' : 'manual')
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
    return () => {
      cancelled = true
    }
  }, [token, doctorEmail, day])

  if (!doctorEmail || !day) {
    return <p className="text-sm text-gray-500">Choose a doctor and a date.</p>
  }
  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (mode === 'loading') return <div className="skeleton h-10" />

  if (mode === 'slots') {
    if (slots.length === 0) {
      return <p className="text-sm text-gray-500">No free times on this day.</p>
    }
    return (
      <div className="flex flex-wrap gap-2">
        {slots.map((s) => (
          <button
            type="button"
            key={s.start}
            aria-pressed={selected === s.start}
            onClick={() => {
              setSelected(s.start)
              onChange(s.start, slotMinutes)
            }}
            className={`rounded border px-3 py-1.5 text-sm ${
              selected === s.start
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-gray-300 bg-white hover:bg-gray-50'
            }`}
          >
            {s.start.slice(11, 16)}
          </button>
        ))}
      </div>
    )
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="mb-1 block text-xs text-gray-500">
          This doctor has no schedule yet. Pick a time yourself:
        </label>
        <input
          type="time"
          className={inputClass}
          value={manualTime}
          onChange={(e) => {
            setManualTime(e.target.value)
            if (e.target.value) onChange(`${day}T${e.target.value}:00`, manualMinutes)
          }}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs text-gray-500">Duration</label>
        <select
          className={inputClass}
          value={manualMinutes}
          onChange={(e) => {
            const m = Number(e.target.value)
            setManualMinutes(m)
            if (manualTime) onChange(`${day}T${manualTime}:00`, m)
          }}
        >
          <option value={15}>15 minutes</option>
          <option value={30}>30 minutes</option>
          <option value={45}>45 minutes</option>
          <option value={60}>60 minutes</option>
        </select>
      </div>
    </div>
  )
}

/* ---------------- Page ---------------- */

export default function Appointments({ token, user }: Props) {
  const [view, setView] = useState<'day' | 'week'>('day')
  const [day, setDay] = useState(today())
  const [items, setItems] = useState<Appointment[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [refresh, setRefresh] = useState(0)

  const [doctors, setDoctors] = useState<User[]>([])
  const [showForm, setShowForm] = useState(false)
  const [patientId, setPatientId] = useState('')
  const [doctorEmail, setDoctorEmail] = useState('')
  const [bookDate, setBookDate] = useState(today())
  const [start, setStart] = useState('')
  const [minutes, setMinutes] = useState(30)
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [movingId, setMovingId] = useState<string | null>(null)
  const [moveDate, setMoveDate] = useState('')
  const [moveStart, setMoveStart] = useState('')
  const [moveMinutes, setMoveMinutes] = useState(30)
  const [moveError, setMoveError] = useState('')
  const [moveSaving, setMoveSaving] = useState(false)

  const canBook = user.role === 'admin' || user.role === 'receptionist'
  const canComplete = user.role === 'admin' || user.role === 'doctor'

  const rangeStart = view === 'week' ? mondayOf(day) : day
  const rangeDays = view === 'week' ? 7 : 1
  const step = view === 'week' ? 7 : 1

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listAppointmentsRange(token, rangeStart, rangeDays)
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
  }, [token, rangeStart, rangeDays, refresh])

  useEffect(() => {
    if (!canBook) return
    listDoctors(token)
      .then((d) => {
        setDoctors(d)
        setDoctorEmail((prev) => prev || d[0]?.email || '')
      })
      .catch(() => {})
  }, [token, canBook])

  async function handleBook(e: FormEvent) {
    e.preventDefault()
    if (!start) {
      setFormError('Choose a time first')
      return
    }
    setFormError('')
    setSaving(true)
    try {
      await bookAppointment(token, {
        patient_id: patientId.trim(),
        doctor_email: doctorEmail,
        start_time: start,
        duration_minutes: minutes,
        reason: reason.trim() || null,
      })
      showToast('Appointment booked')
      setShowForm(false)
      setPatientId('')
      setReason('')
      setDay(start.slice(0, 10))
      setStart('')
      setRefresh((r) => r + 1)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  async function changeStatus(id: string, status: 'completed' | 'cancelled' | 'no_show') {
    if (status === 'cancelled' && !window.confirm('Cancel this appointment?')) return
    if (status === 'no_show' && !window.confirm('Mark this patient as a no-show?')) return
    try {
      await setAppointmentStatus(token, id, status)
      showToast(
        status === 'completed'
          ? 'Appointment completed'
          : status === 'cancelled'
            ? 'Appointment cancelled'
            : 'Marked as no-show',
      )
      setRefresh((r) => r + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  function startMove(a: Appointment) {
    setMovingId(a.id)
    setMoveDate(a.start_time.slice(0, 10))
    setMoveStart('')
    setMoveError('')
  }

  async function handleMove(a: Appointment) {
    if (!moveStart) {
      setMoveError('Choose a new time first')
      return
    }
    setMoveError('')
    setMoveSaving(true)
    try {
      await rescheduleAppointment(token, a.id, moveStart, moveMinutes)
      showToast('Appointment moved')
      setMovingId(null)
      setRefresh((r) => r + 1)
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setMoveSaving(false)
    }
  }

  const monday = mondayOf(day)
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i))

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Appointments</h2>
        {canBook && (
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            {showForm ? 'Close' : '+ Book appointment'}
          </button>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleBook}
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
              onChange={(e) => {
                setDoctorEmail(e.target.value)
                setStart('')
              }}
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
            <label className="mb-1 block text-sm font-medium text-gray-700">Date</label>
            <input
              required
              type="date"
              className={inputClass}
              value={bookDate}
              onChange={(e) => {
                setBookDate(e.target.value)
                setStart('')
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Reason (optional)
            </label>
            <input
              className={inputClass}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium text-gray-700">Time</p>
            <SlotPicker
              token={token}
              doctorEmail={doctorEmail}
              day={bookDate}
              onChange={(s, m) => {
                setStart(s)
                setMinutes(m)
              }}
            />
          </div>

          {formError && <p className="text-sm text-red-600 sm:col-span-2">{formError}</p>}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-5 py-2 font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Book'}
            </button>
          </div>
        </form>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex overflow-hidden rounded border border-gray-300 bg-white text-sm">
          {(['day', 'week'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={`px-4 py-2 capitalize ${
                view === v ? 'bg-blue-50 font-medium text-blue-700' : 'text-gray-600'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
        <button
          onClick={() => setDay(addDays(day, -step))}
          aria-label="Previous"
          className="rounded border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50"
        >
          ‹
        </button>
        <input
          type="date"
          value={day}
          onChange={(e) => setDay(e.target.value)}
          className="rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
        />
        <button
          onClick={() => setDay(addDays(day, step))}
          aria-label="Next"
          className="rounded border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50"
        >
          ›
        </button>
        <button
          onClick={() => setDay(today())}
          className="rounded border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50"
        >
          Today
        </button>
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      {view === 'week' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {weekDays.map((date) => {
            const dayItems = items.filter((a) => a.start_time.slice(0, 10) === date)
            return (
              <div
                key={date}
                className={`rounded-xl bg-white p-3 shadow ${
                  date === today() ? 'ring-2 ring-blue-400' : ''
                }`}
              >
                <button
                  onClick={() => {
                    setDay(date)
                    setView('day')
                  }}
                  className="mb-2 block w-full text-left text-sm font-semibold text-gray-800 hover:text-blue-700"
                >
                  {parse(date).toLocaleDateString(undefined, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                </button>
                {dayItems.length === 0 && <p className="text-xs text-gray-400">Nothing booked</p>}
                <div className="space-y-2">
                  {dayItems.map((a) => (
                    <div key={a.id} className="rounded border border-gray-200 p-2 text-xs">
                      <p className="font-medium text-gray-900">
                        {a.start_time.slice(11, 16)} - {a.end_time.slice(11, 16)}
                      </p>
                      <p className="font-mono text-blue-700">{a.patient_id}</p>
                      <p className="truncate text-gray-500">{a.doctor_email}</p>
                      <span
                        className={`mt-1 inline-block rounded px-1.5 py-0.5 ${statusStyle[a.status]}`}
                      >
                        {statusLabel(a.status)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {view === 'day' && (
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
                <Fragment key={a.id}>
                  <tr className="border-b last:border-0">
                    <td className="whitespace-nowrap px-4 py-3">
                      {a.start_time.slice(11, 16)} - {a.end_time.slice(11, 16)}
                    </td>
                    <td className="px-4 py-3 font-mono text-blue-700">{a.patient_id}</td>
                    <td className="px-4 py-3">{a.doctor_email}</td>
                    <td className="px-4 py-3">{a.reason ?? '-'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${statusStyle[a.status]}`}
                      >
                        {statusLabel(a.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {a.status === 'scheduled' && (
                        <div className="flex flex-wrap justify-end gap-2">
                          {canComplete && (
                            <button
                              onClick={() => changeStatus(a.id, 'completed')}
                              className="rounded border border-green-600 px-2 py-1 text-xs text-green-700 hover:bg-green-50"
                            >
                              Complete
                            </button>
                          )}
                          {canBook && (
                            <button
                              onClick={() => (movingId === a.id ? setMovingId(null) : startMove(a))}
                              className="rounded border border-blue-600 px-2 py-1 text-xs text-blue-700 hover:bg-blue-50"
                            >
                              {movingId === a.id ? 'Close' : 'Move'}
                            </button>
                          )}
                          <button
                            onClick={() => changeStatus(a.id, 'no_show')}
                            className="rounded border border-orange-500 px-2 py-1 text-xs text-orange-700 hover:bg-orange-50"
                          >
                            No-show
                          </button>
                          <button
                            onClick={() => changeStatus(a.id, 'cancelled')}
                            className="rounded border border-red-500 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                  {movingId === a.id && (
                    <tr className="border-b bg-gray-50">
                      <td colSpan={6} className="px-4 py-4">
                        <div className="grid gap-3">
                          <div className="max-w-xs">
                            <label className="mb-1 block text-xs font-medium text-gray-700">
                              New date
                            </label>
                            <input
                              type="date"
                              className={inputClass}
                              value={moveDate}
                              onChange={(e) => {
                                setMoveDate(e.target.value)
                                setMoveStart('')
                              }}
                            />
                          </div>
                          <SlotPicker
                            token={token}
                            doctorEmail={a.doctor_email}
                            day={moveDate}
                            onChange={(s, m) => {
                              setMoveStart(s)
                              setMoveMinutes(m)
                            }}
                          />
                          {moveError && <p className="text-sm text-red-600">{moveError}</p>}
                          <div>
                            <button
                              onClick={() => handleMove(a)}
                              disabled={moveSaving}
                              className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                            >
                              {moveSaving ? 'Saving...' : 'Save new time'}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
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
      )}

      {loading && <p className="mt-2 text-sm text-gray-500">Loading...</p>}
    </div>
  )
}