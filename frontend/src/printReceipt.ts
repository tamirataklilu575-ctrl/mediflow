import type { Invoice, Patient } from './api'

const esc = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const money = (n: number) => n.toFixed(2)

function parseUtc(value: string) {
  const hasZone = /(Z|[+-]\d\d:\d\d)$/.test(value)
  return new Date(hasZone ? value : value + 'Z')
}

export function writeReceipt(w: Window, inv: Invoice, patient: Patient) {
  const items = inv.items
    .map(
      (it) => `<tr>
        <td>${esc(it.description)}</td>
        <td class="num">${it.quantity}</td>
        <td class="num">${money(it.unit_price)}</td>
        <td class="num">${money(it.quantity * it.unit_price)}</td>
      </tr>`,
    )
    .join('')

  const payments = inv.payments
    .map(
      (p) => `<tr>
        <td>${esc(parseUtc(p.paid_at).toLocaleString())}</td>
        <td>${p.kind === 'refund' ? 'Refund' : 'Payment'}${p.reason ? ' (' + esc(p.reason) + ')' : ''}</td>
        <td>${esc(p.method.replace('_', ' '))}</td>
        <td class="num">${p.kind === 'refund' ? '-' : ''}${money(p.amount)}</td>
      </tr>`,
    )
    .join('')

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Receipt ${esc(inv.invoice_number)}</title>
<style>
  body { font-family: "Public Sans", "Noto Sans Ethiopic", Arial, sans-serif; color: #111; margin: 36px; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0f7a70; padding-bottom: 12px; }
  h1 { margin: 0; font-size: 24px; color: #0b6159; }
  h2 { font-size: 15px; margin: 24px 0 6px; }
  .muted { color: #555; font-size: 13px; }
  .patient { margin: 16px 0; font-size: 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { border: 1px solid #ccc; padding: 7px 8px; text-align: left; }
  th { background: #eef2f1; }
  .num { text-align: right; white-space: nowrap; }
  .totals { margin-top: 16px; margin-left: auto; width: 280px; font-size: 14px; }
  .totals div { display: flex; justify-content: space-between; padding: 3px 0; }
  .strong { font-weight: bold; font-size: 16px; border-top: 2px solid #111; margin-top: 4px; padding-top: 6px; }
  .demo { margin-top: 40px; font-size: 12px; color: #777; border-top: 1px dashed #bbb; padding-top: 8px; }
</style>
</head>
<body>
  <div class="top">
    <div>
      <h1>MediFlow Clinic</h1>
      <div class="muted">Receipt</div>
    </div>
    <div class="muted" style="text-align:right">
      Invoice: <strong>${esc(inv.invoice_number)}</strong><br />
      Date: ${esc(parseUtc(inv.created_at).toLocaleDateString())}
    </div>
  </div>

  <div class="patient">
    <strong>${esc(patient.first_name)} ${esc(patient.last_name)}</strong>
    (${esc(patient.patient_id)})<br />
    <span class="muted">${esc(patient.phone)}</span>
  </div>

  <table>
    <thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Unit price (ETB)</th><th class="num">Amount (ETB)</th></tr></thead>
    <tbody>${items}</tbody>
  </table>

  <h2>Payments</h2>
  <table>
    <thead><tr><th>Date</th><th>Type</th><th>Method</th><th class="num">Amount (ETB)</th></tr></thead>
    <tbody>${payments || '<tr><td colspan="4">No payments yet</td></tr>'}</tbody>
  </table>

  <div class="totals">
    <div><span>Total</span><span>${money(inv.total)} ETB</span></div>
    <div><span>Paid (after refunds)</span><span>${money(inv.paid_amount)} ETB</span></div>
    <div class="strong"><span>Balance</span><span>${money(inv.balance)} ETB</span></div>
  </div>

  <div class="demo">Demo system with made-up data. This is not a valid receipt.</div>
</body>
</html>`

  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  window.setTimeout(() => w.print(), 400)
}