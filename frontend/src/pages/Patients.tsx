import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createPatient, listPatients } from '../api'
import type { Patient, PatientInput, User } from '../api'
import { showToast } from '../toast'

type Props = { token: string; user: User }

const emptyForm: PatientInput = {
  first_name: '',
  last_name: '',
  gender: 'male',
  date_of_birth: '',
  phone: '',
  address: '',
  emergency_contact: '',
}

const inputClass =
  'w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none'

export default function Patients({ token, user }: Props) {
  const [patients, setPatients] = useState<Patient[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<PatientInput>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const canRegister = user.role === 'admin' || user.role === 'receptionist'

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      setLoading(true)
      listPatients(token, query)
        .then((data) => {
          if (!cancelled) {
            setPatients(data)
            setError('')
          }
        })
        .catch((e: Error) => {
          if (!cancelled) setError(e.message)
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, token, refresh])

  function updateField<K extends keyof PatientInput>(key: K, value: PatientInput[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      await createPatient(token, {
        ...form,
        address: form.address || null,
        emergency_contact: form.emergency_contact || null,
      })
      setForm(emptyForm)
      setShowForm(false)
      showToast('Patient registered')
      setRefresh((r) => r + 1)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Patients</h2>
        {canRegister && (
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            {showForm ? 'Close' : '+ Register patient'}
          </button>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mb-6 grid gap-4 rounded-xl bg-white p-6 shadow sm:grid-cols-2"
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">First name</label>
            <input
              required
              minLength={2}
              className={inputClass}
              value={form.first_name}
              onChange={(e) => updateField('first_name', e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Last name</label>
            <input
              required
              minLength={2}
              className={inputClass}
              value={form.last_name}
              onChange={(e) => updateField('last_name', e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Gender</label>
            <select
              className={inputClass}
              value={form.gender}
              onChange={(e) => updateField('gender', e.target.value as 'male' | 'female')}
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
              onChange={(e) => updateField('date_of_birth', e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Phone</label>
            <input
              required
              minLength={7}
              className={inputClass}
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Address (optional)</label>
            <input
              className={inputClass}
              value={form.address ?? ''}
              onChange={(e) => updateField('address', e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Emergency contact (optional)
            </label>
            <input
              className={inputClass}
              value={form.emergency_contact ?? ''}
              onChange={(e) => updateField('emergency_contact', e.target.value)}
            />
          </div>

          {formError && <p className="text-sm text-red-600 sm:col-span-2">{formError}</p>}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save patient'}
            </button>
          </div>
        </form>
      )}

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name, phone or patient ID..."
        className="mb-4 w-full rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
      />

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="overflow-x-auto rounded-xl bg-white shadow">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-gray-50 text-gray-600">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Gender</th>
              <th className="px-4 py-3">Date of birth</th>
              <th className="px-4 py-3">Phone</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((p) => (
              <tr key={p.patient_id} className="border-b last:border-0">
                <td className="px-4 py-3 font-mono text-blue-700">{p.patient_id}</td>
                <td className="px-4 py-3">
                  {p.first_name} {p.last_name}
                </td>
                <td className="px-4 py-3 capitalize">{p.gender}</td>
                <td className="px-4 py-3">{p.date_of_birth}</td>
                <td className="px-4 py-3">{p.phone}</td>
              </tr>
            ))}
            {!loading && patients.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                  {query ? 'No patients match your search.' : 'No patients yet. Register the first one with "+ Register patient".'}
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