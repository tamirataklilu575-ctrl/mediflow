import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  getMedicalHistory,
  getPatient,
  getVisits,
  saveMedicalHistory,
  updatePatient,
} from '../api'
import type { MedicalHistory, Patient, PatientPatch, User, Visit } from '../api'
import { showToast } from '../toast'

type Props = { token: string; user: User; patientId: string; onBack: () => void }
type Tab = 'general' | 'history' | 'visits'

const inputClass =
  'w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none'

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

function ageFrom(dob: string) {
  const [y, m, d] = dob.split('-').map(Number)
  const now = new Date()
  let age = now.getFullYear() - y
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1
  return age
}

function formatWhen(value: string, kind: Visit['kind']) {
  // Appointments are stored in clinic time; records are stored in UTC
  const text = kind === 'record' && !/(Z|[+-]\d\d:\d\d)$/.test(value) ? value + 'Z' : value
  return new Date(text).toLocaleString()
}

const toList = (text: string) =>
  text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

function Chips({ items }: { items: string[] }) {
  if (items.length === 0) return <span className="text-gray-400">None recorded</span>
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((i) => (
        <span key={i} className="rounded bg-blue-50 px-2 py-1 text-sm text-blue-800">
          {i}
        </span>
      ))}
    </div>
  )
}

/* ---------------- General ---------------- */

function GeneralTab({
  token,
  patient,
  canEdit,
  onSaved,
}: {
  token: string
  patient: Patient
  canEdit: boolean
  onSaved: (p: Patient) => void
}) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    gender: 'male' as 'male' | 'female',
    date_of_birth: '',
    phone: '',
    address: '',
    emergency_contact: '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function startEdit() {
    setForm({
      first_name: patient.first_name,
      last_name: patient.last_name,
      gender: patient.gender,
      date_of_birth: patient.date_of_birth,
      phone: patient.phone,
      address: patient.address ?? '',
      emergency_contact: patient.emergency_contact ?? '',
    })
    setError('')
    setEditing(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const payload: PatientPatch = {}
    if (form.first_name.trim() !== patient.first_name) payload.first_name = form.first_name.trim()
    if (form.last_name.trim() !== patient.last_name) payload.last_name = form.last_name.trim()
    if (form.gender !== patient.gender) payload.gender = form.gender
    if (form.date_of_birth !== patient.date_of_birth) payload.date_of_birth = form.date_of_birth
    if (form.phone.trim() !== patient.phone) payload.phone = form.phone.trim()
    if (form.address.trim() !== (patient.address ?? '')) payload.address = form.address.trim()
    if (form.emergency_contact.trim() !== (patient.emergency_contact ?? '')) {
      payload.emergency_contact = form.emergency_contact.trim()
    }

    if (Object.keys(payload).length === 0) {
      setEditing(false)
      return
    }

    setSaving(true)
    setError('')
    try {
      const updated = await updatePatient(token, patient.patient_id, payload)
      onSaved(updated)
      setEditing(false)
      showToast('Patient updated')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    return (
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">First name</label>
          <input
            required
            minLength={2}
            className={inputClass}
            value={form.first_name}
            onChange={(e) => setForm({ ...form, first_name: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Last name</label>
          <input
            required
            minLength={2}
            className={inputClass}
            value={form.last_name}
            onChange={(e) => setForm({ ...form, last_name: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Gender</label>
          <select
            className={inputClass}
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value as 'male' | 'female' })}
          >
            <option value="male">Male</option>
            <option value="female">Female</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Date of birth</label>
          <input
            required
            type="date"
            className={inputClass}
            value={form.date_of_birth}
            onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Phone</label>
          <input
            required
            minLength={7}
            className={inputClass}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Address</label>
          <input
            className={inputClass}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-medium text-gray-700">Emergency contact</label>
          <input
            className={inputClass}
            value={form.emergency_contact}
            onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })}
          />
        </div>

        {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}

        <div className="flex gap-3 sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded bg-blue-600 px-5 py-2 font-medium text-white disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded border border-gray-300 px-5 py-2 hover:bg-gray-50"
          >
            Cancel
          </button>
        </div>
      </form>
    )
  }

  const rows: [string, string][] = [
    ['First name', patient.first_name],
    ['Last name', patient.last_name],
    ['Gender', patient.gender],
    ['Date of birth', `${patient.date_of_birth} (${ageFrom(patient.date_of_birth)} years)`],
    ['Phone', patient.phone],
    ['Address', patient.address ?? '-'],
    ['Emergency contact', patient.emergency_contact ?? '-'],
  ]

  return (
    <div>
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-gray-500">{label}</dt>
            <dd className="capitalize text-gray-900">{value}</dd>
          </div>
        ))}
      </dl>
      {canEdit && (
        <button
          onClick={startEdit}
          className="mt-6 rounded border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
        >
          Edit details
        </button>
      )}
    </div>
  )
}

/* ---------------- Medical history ---------------- */

function HistoryTab({
  token,
  patientId,
  canEdit,
}: {
  token: string
  patientId: string
  canEdit: boolean
}) {
  const [data, setData] = useState<MedicalHistory | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [bloodGroup, setBloodGroup] = useState('')
  const [allergies, setAllergies] = useState('')
  const [conditions, setConditions] = useState('')
  const [surgeries, setSurgeries] = useState('')
  const [family, setFamily] = useState('')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    getMedicalHistory(token, patientId)
      .then((d) => {
        if (!cancelled) setData(d)
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
    return () => {
      cancelled = true
    }
  }, [token, patientId])

  function startEdit() {
    if (!data) return
    setBloodGroup(data.blood_group ?? '')
    setAllergies(data.allergies.join(', '))
    setConditions(data.chronic_conditions.join(', '))
    setSurgeries(data.past_surgeries.join(', '))
    setFamily(data.family_history ?? '')
    setNotes(data.notes ?? '')
    setFormError('')
    setEditing(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const saved = await saveMedicalHistory(token, patientId, {
        blood_group: bloodGroup || null,
        allergies: toList(allergies),
        chronic_conditions: toList(conditions),
        past_surgeries: toList(surgeries),
        family_history: family.trim() || null,
        notes: notes.trim() || null,
      })
      setData(saved)
      setEditing(false)
      showToast('Medical history saved')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!data) return <div className="skeleton h-32" />

  if (editing) {
    return (
      <form onSubmit={handleSubmit} className="grid gap-4">
        <div className="max-w-xs">
          <label className="mb-1 block text-sm font-medium text-gray-700">Blood group</label>
          <select
            className={inputClass}
            value={bloodGroup}
            onChange={(e) => setBloodGroup(e.target.value)}
          >
            <option value="">Not recorded</option>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Allergies (separate with commas)
          </label>
          <input
            className={inputClass}
            value={allergies}
            onChange={(e) => setAllergies(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Chronic conditions (separate with commas)
          </label>
          <input
            className={inputClass}
            value={conditions}
            onChange={(e) => setConditions(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Past surgeries (separate with commas)
          </label>
          <input
            className={inputClass}
            value={surgeries}
            onChange={(e) => setSurgeries(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Family history</label>
          <textarea
            rows={2}
            className={inputClass}
            value={family}
            onChange={(e) => setFamily(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Notes</label>
          <textarea
            rows={3}
            className={inputClass}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {formError && <p className="text-sm text-red-600">{formError}</p>}

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded bg-blue-600 px-5 py-2 font-medium text-white disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save history'}
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded border border-gray-300 px-5 py-2 hover:bg-gray-50"
          >
            Cancel
          </button>
        </div>
      </form>
    )
  }

  return (
    <div className="grid gap-5">
      <div>
        <p className="mb-1 text-sm text-gray-500">Blood group</p>
        <p className="text-gray-900">
          {data.blood_group ?? <span className="text-gray-400">Not recorded</span>}
        </p>
      </div>
      <div>
        <p className="mb-1 text-sm text-gray-500">Allergies</p>
        <Chips items={data.allergies} />
      </div>
      <div>
        <p className="mb-1 text-sm text-gray-500">Chronic conditions</p>
        <Chips items={data.chronic_conditions} />
      </div>
      <div>
        <p className="mb-1 text-sm text-gray-500">Past surgeries</p>
        <Chips items={data.past_surgeries} />
      </div>
      <div>
        <p className="mb-1 text-sm text-gray-500">Family history</p>
        <p className="whitespace-pre-wrap text-gray-900">
          {data.family_history ?? <span className="text-gray-400">Not recorded</span>}
        </p>
      </div>
      <div>
        <p className="mb-1 text-sm text-gray-500">Notes</p>
        <p className="whitespace-pre-wrap text-gray-900">
          {data.notes ?? <span className="text-gray-400">Not recorded</span>}
        </p>
      </div>
      {data.updated_by && (
        <p className="text-xs text-gray-500">Last updated by {data.updated_by}</p>
      )}
      {canEdit && (
        <div>
          <button
            onClick={startEdit}
            className="rounded border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
          >
            Edit history
          </button>
        </div>
      )}
    </div>
  )
}

/* ---------------- Visits ---------------- */

function VisitsTab({ token, patientId }: { token: string; patientId: string }) {
  const [visits, setVisits] = useState<Visit[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getVisits(token, patientId)
      .then((v) => {
        if (!cancelled) setVisits(v)
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
    return () => {
      cancelled = true
    }
  }, [token, patientId])

  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!visits) return <div className="skeleton h-32" />
  if (visits.length === 0) {
    return <p className="text-gray-500">No visits yet for this patient.</p>
  }

  return (
    <ol className="space-y-3">
      {visits.map((v, i) => (
        <li key={i} className="rounded-lg border border-gray-200 p-4">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded px-2 py-0.5 text-xs font-medium ${
                v.kind === 'record' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
              }`}
            >
              {v.kind === 'record' ? 'Visit record' : `Appointment · ${v.status}`}
            </span>
            <span className="text-sm text-gray-500">{formatWhen(v.when, v.kind)}</span>
          </div>
          <p className="text-sm text-gray-600">{v.doctor_email}</p>
          {v.summary && <p className="mt-1 text-gray-900">{v.summary}</p>}
        </li>
      ))}
    </ol>
  )
}

/* ---------------- Page ---------------- */

export default function PatientProfile({ token, user, patientId, onBack }: Props) {
  const [patient, setPatient] = useState<Patient | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('general')

  const canEditDetails = user.role === 'admin' || user.role === 'receptionist'
  const canSeeHistory = user.role === 'admin' || user.role === 'doctor'
  const canEditHistory = user.role === 'doctor'

  useEffect(() => {
    let cancelled = false
    getPatient(token, patientId)
      .then((p) => {
        if (!cancelled) setPatient(p)
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
    return () => {
      cancelled = true
    }
  }, [token, patientId])

  const tabs: { id: Tab; label: string }[] = [
    { id: 'general', label: 'General' },
    ...(canSeeHistory ? [{ id: 'history' as Tab, label: 'Medical history' }] : []),
    { id: 'visits', label: 'Visits' },
  ]

  return (
    <div>
      <button onClick={onBack} className="mb-4 text-sm text-blue-700 hover:underline">
        ← Back to patients
      </button>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {!patient && !error && <div className="skeleton h-40" />}

      {patient && (
        <>
          <div className="mb-4 rounded-xl bg-white p-5 shadow">
            <p className="font-mono text-sm text-blue-700">{patient.patient_id}</p>
            <h2 className="text-xl font-semibold text-gray-900">
              {patient.first_name} {patient.last_name}
            </h2>
            <p className="text-sm capitalize text-gray-600">
              {patient.gender} · {ageFrom(patient.date_of_birth)} years · {patient.phone}
            </p>
          </div>

          <div className="rounded-xl bg-white shadow">
            <div className="flex gap-1 overflow-x-auto border-b px-4">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium ${
                    tab === t.id
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="p-5">
              {tab === 'general' && (
                <GeneralTab
                  token={token}
                  patient={patient}
                  canEdit={canEditDetails}
                  onSaved={setPatient}
                />
              )}
              {tab === 'history' && canSeeHistory && (
                <HistoryTab token={token} patientId={patient.patient_id} canEdit={canEditHistory} />
              )}
              {tab === 'visits' && <VisitsTab token={token} patientId={patient.patient_id} />}
            </div>
          </div>
        </>
      )}
    </div>
  )
}