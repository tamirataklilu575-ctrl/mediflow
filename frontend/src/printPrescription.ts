import type { Patient, Prescription } from './api'

const esc = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

function ageFrom(dob: string) {
  const [y, m, d] = dob.split('-').map(Number)
  const now = new Date()
  let age = now.getFullYear() - y
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1
  return age
}

function parseUtc(value: string) {
  const hasZone = /(Z|[+-]\d\d:\d\d)$/.test(value)
  return new Date(hasZone ? value : value + 'Z')
}

// Open the window right at the click, so browsers do not block it
export function openPrintWindow(): Window | null {
  return window.open('', '_blank')
}

export function writePrescription(w: Window, p: Prescription, patient: Patient) {
  const rows = p.items
    .map(
      (item, i) => `<tr>
        <td>${i + 1}</td>
        <td><strong>${esc(item.medication_name)}</strong></td>
        <td>${esc(item.dosage)}</td>
        <td>${esc(item.frequency)}</td>
        <td>${item.duration_days}</td>
        <td>${esc(item.instructions ?? '')}</td>
      </tr>`,
    )
    .join('')

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Prescription ${esc(patient.patient_id)}</title>
<style>
  body { font-family: "Public Sans", "Noto Sans Ethiopic", Arial, sans-serif; color: #111; margin: 36px; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0f7a70; padding-bottom: 12px; }
  h1 { margin: 0; font-size: 24px; color: #0b6159; }
  .muted { color: #555; font-size: 13px; }
  .patient { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; margin: 20px 0; font-size: 14px; }
  .label { color: #555; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 14px; }
  th, td { border: 1px solid #ccc; padding: 8px; text-align: left; vertical-align: top; }
  th { background: #eef2f1; }
  .rx { font-size: 28px; font-weight: bold; color: #0b6159; margin-top: 12px; }
  .sign { margin-top: 64px; display: flex; justify-content: space-between; font-size: 14px; }
  .line { border-top: 1px solid #111; width: 240px; padding-top: 6px; }
  .demo { margin-top: 40px; font-size: 12px; color: #777; border-top: 1px dashed #bbb; padding-top: 8px; }
</style>
</head>
<body>
  <div class="top">
    <div>
      <h1>MediFlow Clinic</h1>
      <div class="muted">Prescription</div>
    </div>
    <div class="muted" style="text-align:right">
      Date: ${esc(parseUtc(p.created_at).toLocaleDateString())}<br />
      Ref: ${esc(p.id)}
    </div>
  </div>

  <div class="patient">
    <div><span class="label">Patient:</span> <strong>${esc(patient.first_name)} ${esc(patient.last_name)}</strong></div>
    <div><span class="label">Patient ID:</span> ${esc(patient.patient_id)}</div>
    <div><span class="label">Age:</span> ${ageFrom(patient.date_of_birth)} years</div>
    <div><span class="label">Gender:</span> ${esc(patient.gender)}</div>
  </div>

  <div class="rx">&#8478;</div>
  <table>
    <thead>
      <tr><th>#</th><th>Medication</th><th>Dosage</th><th>Frequency</th><th>Days</th><th>Instructions</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="sign">
    <div>
      <div class="line">Doctor: ${esc(p.doctor_email)}</div>
    </div>
    <div>
      <div class="line">Signature and stamp</div>
    </div>
  </div>

  <div class="demo">Demo system with made-up data. This is not a valid medical document.</div>
</body>
</html>`

  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  window.setTimeout(() => w.print(), 400)
}