import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { addExpense, listExpenses, voidExpense } from '../api'
import type { Expense } from '../api'
import { showToast } from '../toast'

type Props = { token: string }

const CATEGORIES = ['supplies', 'salaries', 'rent', 'utilities', 'equipment', 'other']

const inputClass =
  'w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none'

const money = (n: number) => n.toFixed(2)
const todayText = () => new Date().toLocaleDateString('en-CA')

export default function Expenses({ token }: Props) {
  const [month, setMonth] = useState(todayText().slice(0, 7))
  const [items, setItems] = useState<Expense[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  const [showForm, setShowForm] = useState(false)
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('supplies')
  const [amount, setAmount] = useState('')
  const [spentOn, setSpentOn] = useState(todayText())
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [voidingId, setVoidingId] = useState<string | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState('')

  useEffect(() => {
    if (!month) return
    let cancelled = false
    setLoading(true)
    listExpenses(token, month)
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
  }, [token, month, refresh])

  const total = items.filter((e) => !e.voided).reduce((sum, e) => sum + e.amount, 0)

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      await addExpense(token, {
        description: description.trim(),
        category,
        amount: Number(amount),
        spent_on: spentOn,
      })
      showToast('Expense recorded')
      setShowForm(false)
      setDescription('')
      setAmount('')
      setMonth(spentOn.slice(0, 7))
      setRefresh((r) => r + 1)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  async function handleVoid(id: string) {
    setVoidError('')
    try {
      await voidExpense(token, id, voidReason.trim())
      showToast('Expense voided')
      setVoidingId(null)
      setVoidReason('')
      setRefresh((r) => r + 1)
    } catch (err) {
      setVoidError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Expenses</h2>
        <div className="flex gap-3">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Month"
            className="rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
          />
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            {showForm ? 'Close' : '+ Add expense'}
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="mb-6 grid gap-4 rounded-xl bg-white p-6 shadow sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium text-gray-700">Description</label>
            <input
              required
              minLength={2}
              className={inputClass}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Category</label>
            <select
              className={inputClass}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Amount (ETB)</label>
            <input
              required
              type="number"
              step="0.01"
              min="0.01"
              className={inputClass}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Date spent</label>
            <input
              required
              type="date"
              max={todayText()}
              className={inputClass}
              value={spentOn}
              onChange={(e) => setSpentOn(e.target.value)}
            />
          </div>

          {formError && <p className="text-sm text-red-600 sm:col-span-2">{formError}</p>}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-5 py-2 font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save expense'}
            </button>
          </div>
        </form>
      )}

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <p className="mb-3 text-gray-700">
        Total for this month: <strong className="text-orange-700">{money(total)} ETB</strong>
      </p>

      <div className="overflow-x-auto rounded-xl bg-white shadow">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-gray-50 text-gray-600">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Amount (ETB)</th>
              <th className="px-4 py-3">Recorded by</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <tr key={e.id} className={`border-b last:border-0 ${e.voided ? 'opacity-60' : ''}`}>
                <td className="whitespace-nowrap px-4 py-3">{e.spent_on}</td>
                <td className="px-4 py-3">
                  <span className={e.voided ? 'line-through' : ''}>{e.description}</span>
                  {e.voided && (
                    <span className="ml-2 rounded bg-gray-200 px-2 py-0.5 text-xs text-gray-700">
                      void: {e.void_reason}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 capitalize">{e.category}</td>
                <td className="px-4 py-3">{money(e.amount)}</td>
                <td className="px-4 py-3">{e.recorded_by}</td>
                <td className="px-4 py-3 text-right">
                  {!e.voided &&
                    (voidingId === e.id ? (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <input
                          value={voidReason}
                          onChange={(ev) => setVoidReason(ev.target.value)}
                          placeholder="Reason (required)"
                          aria-label="Reason"
                          className="rounded border border-gray-300 px-2 py-1 text-xs"
                        />
                        <button
                          onClick={() => handleVoid(e.id)}
                          className="rounded border border-red-500 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => {
                            setVoidingId(null)
                            setVoidReason('')
                            setVoidError('')
                          }}
                          className="rounded border border-gray-300 px-2 py-1 text-xs"
                        >
                          Close
                        </button>
                        {voidError && <p className="w-full text-xs text-red-600">{voidError}</p>}
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          setVoidingId(e.id)
                          setVoidReason('')
                          setVoidError('')
                        }}
                        className="rounded border border-red-500 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                      >
                        Void
                      </button>
                    ))}
                </td>
              </tr>
            ))}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-gray-500">
                  No expenses recorded for this month.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {loading && <p className="mt-2 text-sm text-gray-500">Loading...</p>}
      <p className="mt-3 text-xs text-gray-500">
        Expenses are never deleted. A void expense stays in the list and is left out of the totals.
      </p>
    </div>
  )
}