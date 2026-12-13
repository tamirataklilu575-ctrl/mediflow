import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createUser, listUsers, setUserActive } from '../api'
import type { StaffInput, User } from '../api'
import { showToast } from '../toast'

type Props = { token: string; user: User }

const inputClass =
  'w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none'

const emptyForm: StaffInput = { email: '', full_name: '', password: '', role: 'receptionist' }

export default function Users({ token, user }: Props) {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<StaffInput>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listUsers(token)
      .then((data) => {
        if (!cancelled) {
          setUsers(data)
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
  }, [token, refresh])

  function updateField<K extends keyof StaffInput>(key: K, value: StaffInput[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      await createUser(token, {
        ...form,
        email: form.email.trim(),
        full_name: form.full_name.trim(),
      })
      setForm(emptyForm)
      showToast('Account created')
      setShowForm(false)
      setRefresh((r) => r + 1)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(target: User) {
    const action = target.is_active ? 'Block' : 'Unblock'
    if (!window.confirm(`${action} ${target.full_name}?`)) return
    try {
      await setUserActive(token, target.id, !target.is_active)
      showToast(target.is_active ? 'Staff blocked' : 'Staff unblocked')
      setRefresh((r) => r + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Staff</h2>
        <button
          onClick={() => setShowForm((s) => !s)}
          className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          {showForm ? 'Close' : '+ Add staff'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mb-6 grid gap-4 rounded-xl bg-white p-6 shadow sm:grid-cols-2"
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Full name</label>
            <input
              required
              minLength={2}
              className={inputClass}
              value={form.full_name}
              onChange={(e) => updateField('full_name', e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Email</label>
            <input
              required
              type="email"
              className={inputClass}
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Password (at least 8 characters)
            </label>
            <input
              required
              type="password"
              minLength={8}
              className={inputClass}
              value={form.password}
              onChange={(e) => updateField('password', e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Role</label>
            <select
              className={inputClass}
              value={form.role}
              onChange={(e) => updateField('role', e.target.value as StaffInput['role'])}
            >
              <option value="receptionist">Receptionist</option>
              <option value="doctor">Doctor</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          {formError && <p className="text-sm text-red-600 sm:col-span-2">{formError}</p>}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Create account'}
            </button>
          </div>
        </form>
      )}

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="overflow-x-auto rounded-xl bg-white shadow">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-gray-50 text-gray-600">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="px-4 py-3">{u.full_name}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3 capitalize">{u.role}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${
                      u.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'
                    }`}
                  >
                    {u.is_active ? 'active' : 'blocked'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {u.id !== user.id && (
                    <button
                      onClick={() => toggleActive(u)}
                      className={`rounded border px-2 py-1 text-xs ${
                        u.is_active
                          ? 'border-red-500 text-red-600 hover:bg-red-50'
                          : 'border-green-600 text-green-700 hover:bg-green-50'
                      }`}
                    >
                      {u.is_active ? 'Block' : 'Unblock'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {loading && <p className="mt-2 text-sm text-gray-500">Loading...</p>}
    </div>
  )
}