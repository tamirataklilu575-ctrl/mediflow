import { useEffect, useState } from 'react'
import { getSchedule, listDoctors, saveSchedule } from '../api'
import type { User } from '../api'
import { showToast } from '../toast'

type Props = { token: string; user: User }
type Row = { id: number; weekday: number; start: string; end: string }

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const inputClass =
  'rounded border border-gray-300 px-2 py-1.5 focus:border-blue-500 focus:outline-none'

let counter = 0
const newId = () => ++counter

export default function Schedules({ token, user }: Props) {
  const isAdmin = user.role === 'admin'
  const [doctors, setDoctors] = useState<User[]>([])
  const [doctorEmail, setDoctorEmail] = useState(isAdmin ? '' : user.email)
  const [slotMinutes, setSlotMinutes] = useState(30)
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isAdmin) return
    listDoctors(token)
      .then((d) => {
        setDoctors(d)
        setDoctorEmail((prev) => prev || d[0]?.email || '')
      })
      .catch((e: Error) => setError(e.message))
  }, [token, isAdmin])

  useEffect(() => {
    if (!doctorEmail) return
    let cancelled = false
    setLoading(true)
    getSchedule(token, doctorEmail)
      .then((s) => {
        if (cancelled) return
        setSlotMinutes(s.slot_minutes)
        setRows(s.blocks.map((b) => ({ id: newId(), ...b })))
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
  }, [token, doctorEmail])

  function updateRow(id: number, key: 'start' | 'end', value: string) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [key]: value } : r)))
  }

  function addRow(weekday: number) {
    setRows((rs) => [...rs, { id: newId(), weekday, start: '09:00', end: '12:00' }])
  }

  function fillWorkWeek() {
    const filled: Row[] = []
    for (let weekday = 0; weekday < 5; weekday++) {
      filled.push({ id: newId(), weekday, start: '09:00', end: '12:00' })
      filled.push({ id: newId(), weekday, start: '14:00', end: '17:00' })
    }
    setRows(filled)
  }

  async function handleSave() {
    setSaving(true)
    setError('')
    try {
      await saveSchedule(token, doctorEmail, {
        slot_minutes: slotMinutes,
        blocks: rows.map((r) => ({ weekday: r.weekday, start: r.start, end: r.end })),
      })
      showToast('Schedule saved')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold text-gray-800">Doctor schedules</h2>

      <div className="mb-6 flex flex-wrap items-end gap-4">
        {isAdmin ? (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Doctor</label>
            <select
              className={`${inputClass} min-w-64`}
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
        ) : (
          <p className="text-sm text-gray-600">
            Your schedule: <span className="font-medium">{user.email}</span>
          </p>
        )}
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Appointment length</label>
          <select
            className={inputClass}
            value={slotMinutes}
            onChange={(e) => setSlotMinutes(Number(e.target.value))}
          >
            {[10, 15, 20, 30, 45, 60].map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={fillWorkWeek}
          className="rounded border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50"
        >
          Fill Mon-Fri (09:00-12:00 and 14:00-17:00)
        </button>
      </div>

      <p className="mb-4 text-sm text-gray-500">
        If a doctor has working hours here, appointments can only be booked inside them. If no
        hours are set, any time is accepted.
      </p>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {loading && <div className="skeleton mb-4 h-24" />}

      {!loading && doctorEmail && (
        <div className="space-y-3">
          {DAYS.map((name, weekday) => {
            const dayRows = rows.filter((r) => r.weekday === weekday)
            return (
              <div key={name} className="rounded-xl bg-white p-4 shadow">
                <div className="mb-2 flex items-center justify-between">
                  <p className="font-medium text-gray-800">{name}</p>
                  <button
                    onClick={() => addRow(weekday)}
                    className="text-sm text-blue-700 hover:underline"
                  >
                    + Add hours
                  </button>
                </div>
                {dayRows.length === 0 && <p className="text-sm text-gray-400">Not working</p>}
                {dayRows.map((r) => (
                  <div key={r.id} className="mb-2 flex flex-wrap items-center gap-2">
                    <input
                      type="time"
                      aria-label={`${name} start`}
                      className={inputClass}
                      value={r.start}
                      onChange={(e) => updateRow(r.id, 'start', e.target.value)}
                    />
                    <span className="text-gray-500">to</span>
                    <input
                      type="time"
                      aria-label={`${name} end`}
                      className={inputClass}
                      value={r.end}
                      onChange={(e) => updateRow(r.id, 'end', e.target.value)}
                    />
                    <button
                      onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
                      aria-label="Remove hours"
                      className="rounded border border-red-500 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )
          })}

          <button
            onClick={handleSave}
            disabled={saving}
            className="rounded bg-blue-600 px-5 py-2 font-medium text-white disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save schedule'}
          </button>
        </div>
      )}
    </div>
  )
}