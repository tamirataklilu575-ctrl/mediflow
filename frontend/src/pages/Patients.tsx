import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { countPatients, createPatient, listPatientsPage } from '../api'
import type { Patient, PatientInput, User } from '../api'
import { showToast } from '../toast'
import PatientProfile from './PatientProfile'

type Props = { token: string; user: User }

const PAGE_SIZE = 10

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
  const [total, setTotal] = useState(0)
  const [query, setQuery] = useState('')
  const [gender, setGender] = useState<'' | 'male' | 'female'>('')
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<PatientInput>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [selectedId, setSelectedId] = useState<string | null>(null)

  const canRegister = user.role === 'admin' || user.role === 'receptionist'

  // A new search or filter starts again from the first page
  useEffect(() => {
    setPage(0)
  }, [query, gender])

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      setLoading(true)
      Promise.all([
        listPatientsPage(token, {
          query,
          gender,
          skip: page * PAGE_SIZE,
          limit: PAGE_SIZE,
        }),
        countPatients(token, query, gender),
      ])
        .then(([list, count]) => {
          if (!cancelled) {
            setPatients(list)
            setTotal(count.total)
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
  }, [query, gender, page, token, refresh])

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

  if (selectedId) {
    return (
      <PatientProfile
        token={token}
        user={user}
        patientId={selectedId}
        onBack={() => {
          setSelectedId(null)
          setRefresh((r) => r + 1)
        }}
      />
    )
  }

  const from = total === 0 ? 0 : page * PAGE_SIZE + 1
  const to = Math.min((page + 1) * PAGE_SIZE, total)
  const hasPrev = page > 0
  const hasNext = (page + 1) * PAGE_SIZE < total

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Patients</h2>
        {canRegister && (
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white"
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
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Address (optional)
            </label>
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
              className="rounded bg-blue-600 px-5 py-2 font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save patient'}
            </button>
          </div>
        </form>
      )}

      <div className="mb-4 flex flex-wrap gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, phone or patient ID..."
          className="min-w-0 flex-1 rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
        />
        <select
          value={gender}
          onChange={(e) => setGender(e.target.value as '' | 'male' | 'female')}
          aria-label="Filter by gender"
          className="rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
        >
          <option value="">All genders</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
        </select>
      </div>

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
              <tr
                key={p.patient_id}
                onClick={() => setSelectedId(p.patient_id)}
                className="cursor-pointer border-b last:border-0 hover:bg-gray-50"
              >
                <td className="px-4 py-3">
                  <button
                    onClick={() => setSelectedId(p.patient_id)}
                    className="font-mono text-blue-700 hover:underline"
                  >
                    {p.patient_id}
                  </button>
                </td>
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
                  {query || gender
                    ? 'No patients match your search.'
                    : 'No patients yet. Register the first one with "+ Register patient".'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600">
        <span>{loading ? 'Loading...' : total === 0 ? '0 patients' : `${from}-${to} of ${total}`}</span>
        <div className="flex gap-2">
          <button
            onClick={() => setPage((p) => p - 1)}
            disabled={!hasPrev}
            className="rounded border border-gray-300 bg-white px-3 py-1 hover:bg-gray-50 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            onClick={() => setPage((p) => p + 1)}
            disabled={!hasNext}
            className="rounded border border-gray-300 bg-white px-3 py-1 hover:bg-gray-50 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  )
}