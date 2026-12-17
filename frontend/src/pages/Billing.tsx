import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  addPayment,
  addRefund,
  cancelInvoice,
  createInvoice,
  getPatient,
  getPatientInvoices,
  listInvoices,
} from '../api'
import type { Invoice, PaymentMethod, User } from '../api'
import { openPrintWindow } from '../printPrescription'
import { writeReceipt } from '../printReceipt'
import { showToast } from '../toast'

type Props = { token: string; user: User }
type Mode = 'patient' | 'outstanding'

const inputClass =
  'w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none'

const statusStyle: Record<Invoice['status'], string> = {
  unpaid: 'bg-red-100 text-red-700',
  partial: 'bg-yellow-100 text-yellow-800',
  paid: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-200 text-gray-600',
}

const methodLabel: Record<PaymentMethod, string> = {
  cash: 'Cash',
  mobile_money: 'Mobile money',
  card: 'Card',
  bank_transfer: 'Bank transfer',
}

const money = (n: number) => n.toFixed(2)

function formatDate(value: string) {
  const hasZone = /(Z|[+-]\d\d:\d\d)$/.test(value)
  return new Date(hasZone ? value : value + 'Z').toLocaleString()
}

type ItemRow = { description: string; quantity: string; unit_price: string }
const emptyRow = (): ItemRow => ({ description: '', quantity: '1', unit_price: '' })

/* ---------------- Payment and refund forms ---------------- */

function MethodSelect({
  value,
  onChange,
}: {
  value: PaymentMethod
  onChange: (m: PaymentMethod) => void
}) {
  return (
    <select
      className={inputClass}
      value={value}
      onChange={(e) => onChange(e.target.value as PaymentMethod)}
    >
      {(Object.keys(methodLabel) as PaymentMethod[]).map((m) => (
        <option key={m} value={m}>
          {methodLabel[m]}
        </option>
      ))}
    </select>
  )
}

function PaymentForm({
  token,
  invoice,
  onDone,
}: {
  token: string
  invoice: Invoice
  onDone: () => void
}) {
  const [amount, setAmount] = useState(String(invoice.balance))
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await addPayment(token, invoice.invoice_number, { amount: Number(amount), method })
      showToast('Payment saved')
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-700">Amount (ETB)</label>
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
        <label className="mb-1 block text-xs font-medium text-gray-700">Method</label>
        <MethodSelect value={method} onChange={setMethod} />
      </div>
      <div className="flex items-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-green-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save payment'}
        </button>
      </div>
      {error && <p className="text-sm text-red-600 sm:col-span-3">{error}</p>}
    </form>
  )
}

function RefundForm({
  token,
  invoice,
  onDone,
}: {
  token: string
  invoice: Invoice
  onDone: () => void
}) {
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!window.confirm(`Refund ${amount} ETB on ${invoice.invoice_number}?`)) return
    setError('')
    setSaving(true)
    try {
      await addRefund(token, invoice.invoice_number, {
        amount: Number(amount),
        method,
        reason: reason.trim(),
      })
      showToast('Refund recorded')
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-3 rounded-lg bg-red-50 p-4 sm:grid-cols-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-700">
          Refund amount (up to {money(invoice.paid_amount)})
        </label>
        <input
          required
          type="number"
          step="0.01"
          min="0.01"
          max={invoice.paid_amount}
          className={inputClass}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-700">Paid back by</label>
        <MethodSelect value={method} onChange={setMethod} />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-700">Reason (required)</label>
        <input
          required
          minLength={3}
          className={inputClass}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      {error && <p className="text-sm text-red-600 sm:col-span-3">{error}</p>}
      <div className="sm:col-span-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Record refund'}
        </button>
        <p className="mt-2 text-xs text-gray-600">
          The original payment stays in the records. The refund is added as a new line.
        </p>
      </div>
    </form>
  )
}

/* ---------------- Page ---------------- */

export default function Billing({ token, user }: Props) {
  const [mode, setMode] = useState<Mode>('patient')
  const [idInput, setIdInput] = useState('')
  const [patientId, setPatientId] = useState('')
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  const [showForm, setShowForm] = useState(false)
  const [rows, setRows] = useState<ItemRow[]>([emptyRow()])
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [payingFor, setPayingFor] = useState<string | null>(null)
  const [refundingFor, setRefundingFor] = useState<string | null>(null)

  const isAdmin = user.role === 'admin'

  useEffect(() => {
    if (mode === 'patient' && !patientId) return
    let cancelled = false
    setLoading(true)
    const request: Promise<Invoice[]> =
      mode === 'patient'
        ? getPatientInvoices(token, patientId)
        : Promise.all([listInvoices(token, 'unpaid'), listInvoices(token, 'partial')]).then(
            ([a, b]) => [...a, ...b].sort((x, y) => y.created_at.localeCompare(x.created_at)),
          )
    request
      .then((data) => {
        if (!cancelled) {
          setInvoices(data)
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
  }, [token, mode, patientId, refresh])

  function resetPanels() {
    setShowForm(false)
    setPayingFor(null)
    setRefundingFor(null)
    setInvoices([])
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault()
    resetPanels()
    setMode('patient')
    setPatientId(idInput.trim().toUpperCase())
  }

  function showOutstanding() {
    resetPanels()
    setMode('outstanding')
  }

  function updateRow(index: number, key: keyof ItemRow, value: string) {
    setRows((rs) => rs.map((r, i) => (i === index ? { ...r, [key]: value } : r)))
  }

  const previewTotal = rows.reduce(
    (sum, r) => sum + (Number(r.quantity) || 0) * (Number(r.unit_price) || 0),
    0,
  )

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      await createInvoice(token, {
        patient_id: patientId,
        items: rows.map((r) => ({
          description: r.description.trim(),
          quantity: Number(r.quantity),
          unit_price: Number(r.unit_price),
        })),
      })
      setRows([emptyRow()])
      setShowForm(false)
      showToast('Invoice created')
      setRefresh((x) => x + 1)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  async function handleCancel(invoiceNumber: string) {
    if (!window.confirm(`Cancel invoice ${invoiceNumber}?`)) return
    try {
      await cancelInvoice(token, invoiceNumber)
      showToast('Invoice cancelled')
      setRefresh((x) => x + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  async function handlePrint(inv: Invoice) {
    const w = openPrintWindow()
    if (!w) {
      showToast('Allow pop-ups for this site to print', 'error')
      return
    }
    try {
      const patient = await getPatient(token, inv.patient_id)
      writeReceipt(w, inv, patient)
    } catch (err) {
      w.close()
      setError(err instanceof Error ? err.message : 'Could not print')
    }
  }

  const outstandingTotal = invoices.reduce((sum, i) => sum + i.balance, 0)

  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold text-gray-800">Billing</h2>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearch} className="flex flex-1 gap-3">
          <input
            required
            value={idInput}
            onChange={(e) => setIdInput(e.target.value)}
            placeholder="Patient ID (example: MF-000001)"
            className="w-full max-w-sm rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            Search
          </button>
        </form>
        <button
          onClick={showOutstanding}
          aria-pressed={mode === 'outstanding'}
          className={`rounded border px-4 py-2 text-sm ${
            mode === 'outstanding'
              ? 'border-blue-600 bg-blue-50 font-medium text-blue-700'
              : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          Show unpaid invoices
        </button>
      </div>

      {mode === 'patient' && patientId && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-gray-700">
            Patient: <span className="font-mono font-semibold text-blue-700">{patientId}</span>
          </p>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            {showForm ? 'Close' : '+ New invoice'}
          </button>
        </div>
      )}

      {mode === 'outstanding' && !loading && (
        <p className="mb-4 text-gray-700">
          {invoices.length} unpaid or partly paid invoices. Total still owed:{' '}
          <strong className="text-red-700">{money(outstandingTotal)} ETB</strong>
        </p>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="mb-6 rounded-xl bg-white p-6 shadow">
          {rows.map((r, i) => (
            <div key={i} className="mb-3 grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="mb-1 block text-xs font-medium text-gray-700">Description</label>
                <input
                  required
                  minLength={2}
                  className={inputClass}
                  value={r.description}
                  onChange={(e) => updateRow(i, 'description', e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-gray-700">Qty</label>
                <input
                  required
                  type="number"
                  min={1}
                  className={inputClass}
                  value={r.quantity}
                  onChange={(e) => updateRow(i, 'quantity', e.target.value)}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium text-gray-700">
                  Unit price (ETB)
                </label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  className={inputClass}
                  value={r.unit_price}
                  onChange={(e) => updateRow(i, 'unit_price', e.target.value)}
                />
              </div>
              <div className="flex items-end sm:col-span-1">
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))}
                    aria-label="Remove item"
                    className="rounded border border-red-500 px-3 py-2 text-xs text-red-600 hover:bg-red-50"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() => setRows((rs) => [...rs, emptyRow()])}
            className="mb-4 text-sm text-blue-600 hover:underline"
          >
            + Add item
          </button>

          <p className="mb-4 text-sm font-semibold text-gray-800">
            Total (preview): {money(previewTotal)} ETB
          </p>

          {formError && <p className="mb-3 text-sm text-red-600">{formError}</p>}

          <button
            type="submit"
            disabled={saving}
            className="rounded bg-blue-600 px-5 py-2 font-medium text-white disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Create invoice'}
          </button>
        </form>
      )}

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {loading && <p className="mb-2 text-sm text-gray-500">Loading...</p>}

      <div className="space-y-4">
        {invoices.map((inv) => (
          <div key={inv.id} className="rounded-xl bg-white p-5 shadow">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono font-semibold text-blue-700">{inv.invoice_number}</span>
                <span className="ml-3 font-mono text-sm text-gray-600">{inv.patient_id}</span>
                <span className="ml-3 text-sm text-gray-500">{formatDate(inv.created_at)}</span>
              </div>
              <span
                className={`rounded px-2 py-0.5 text-xs font-medium ${statusStyle[inv.status]}`}
              >
                {inv.status}
              </span>
            </div>

            <table className="mb-3 w-full text-left text-sm">
              <thead className="border-b text-gray-500">
                <tr>
                  <th className="py-1">Description</th>
                  <th className="py-1">Qty</th>
                  <th className="py-1">Unit price</th>
                  <th className="py-1 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {inv.items.map((it, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="py-1">{it.description}</td>
                    <td className="py-1">{it.quantity}</td>
                    <td className="py-1">{money(it.unit_price)}</td>
                    <td className="py-1 text-right">{money(it.quantity * it.unit_price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex flex-wrap gap-6 text-sm">
              <span>
                Total: <strong>{money(inv.total)}</strong>
              </span>
              <span>
                Paid: <strong className="text-green-700">{money(inv.paid_amount)}</strong>
              </span>
              {inv.refunded_amount > 0 && (
                <span>
                  Refunded: <strong className="text-orange-700">{money(inv.refunded_amount)}</strong>
                </span>
              )}
              <span>
                Balance: <strong className="text-red-700">{money(inv.balance)}</strong>
              </span>
              <span className="text-gray-500">ETB</span>
            </div>

            {inv.payments.length > 0 && (
              <div className="mt-3 space-y-0.5 text-xs">
                {inv.payments.map((p, i) => (
                  <p key={i} className={p.kind === 'refund' ? 'text-red-700' : 'text-gray-500'}>
                    {formatDate(p.paid_at)} ·{' '}
                    {p.kind === 'refund' ? `Refund -${money(p.amount)}` : money(p.amount)} ·{' '}
                    {methodLabel[p.method]} · {p.received_by}
                    {p.reason ? ` · ${p.reason}` : ''}
                  </p>
                ))}
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {(inv.status === 'unpaid' || inv.status === 'partial') && (
                <button
                  onClick={() => {
                    setRefundingFor(null)
                    setPayingFor(payingFor === inv.id ? null : inv.id)
                  }}
                  className="rounded border border-green-600 px-3 py-1 text-xs text-green-700 hover:bg-green-50"
                >
                  {payingFor === inv.id ? 'Close' : '+ Add payment'}
                </button>
              )}
              {isAdmin && inv.paid_amount > 0 && inv.status !== 'cancelled' && (
                <button
                  onClick={() => {
                    setPayingFor(null)
                    setRefundingFor(refundingFor === inv.id ? null : inv.id)
                  }}
                  className="rounded border border-orange-500 px-3 py-1 text-xs text-orange-700 hover:bg-orange-50"
                >
                  {refundingFor === inv.id ? 'Close' : 'Refund'}
                </button>
              )}
              {inv.payments.length > 0 && (
                <button
                  onClick={() => handlePrint(inv)}
                  className="rounded border border-blue-600 px-3 py-1 text-xs text-blue-700 hover:bg-blue-50"
                >
                  Print receipt
                </button>
              )}
              {isAdmin && inv.status === 'unpaid' && inv.payments.length === 0 && (
                <button
                  onClick={() => handleCancel(inv.invoice_number)}
                  className="rounded border border-red-500 px-3 py-1 text-xs text-red-600 hover:bg-red-50"
                >
                  Cancel invoice
                </button>
              )}
            </div>

            {payingFor === inv.id && (
              <PaymentForm
                token={token}
                invoice={inv}
                onDone={() => {
                  setPayingFor(null)
                  setRefresh((x) => x + 1)
                }}
              />
            )}
            {refundingFor === inv.id && (
              <RefundForm
                token={token}
                invoice={inv}
                onDone={() => {
                  setRefundingFor(null)
                  setRefresh((x) => x + 1)
                }}
              />
            )}
          </div>
        ))}

        {mode === 'patient' && patientId && !loading && !error && invoices.length === 0 && (
          <p className="rounded-xl bg-white p-6 text-center text-gray-500 shadow">
            No invoices for this patient yet
          </p>
        )}
        {mode === 'outstanding' && !loading && !error && invoices.length === 0 && (
          <p className="rounded-xl bg-white p-6 text-center text-gray-500 shadow">
            Nothing is owed. Every invoice is paid.
          </p>
        )}
      </div>
    </div>
  )
}