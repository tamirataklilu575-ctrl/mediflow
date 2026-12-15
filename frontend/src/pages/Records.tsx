import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  cancelPrescription,
  createPrescription,
  createRecord,
  getPatient,
  getPatientPrescriptions,
  getPatientRecords,
  logPrescriptionPrint,
} from '../api'
import type { MedicalRecord, Prescription, User } from '../api'
import { openPrintWindow, writePrescription } from '../printPrescription'
import { showToast } from '../toast'

type Props = { token: string; user: User }

const inputClass =
  'w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none'

function formatDate(value: string) {
  const hasZone = /(Z|[+-]\d\d:\d\d)$/.test(value)
  return new Date(hasZone ? value : value + 'Z').toLocaleString()
}

function formatDay(value: string) {
  const hasZone = /(Z|[+-]\d\d:\d\d)$/.test(value)
  return new Date(hasZone ? value : value + 'Z').toLocaleDateString()
}

const toList = (text: string) =>
  text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

const numOrNull = (value: string) => (value.trim() === '' ? null : Number(value))

function bmiOf(weight: number | null, height: number | null) {
  if (!weight || !height) return null
  return (weight / Math.pow(height / 100, 2)).toFixed(1)
}

function Vital({ label, value }: { label: string; value: string }) {
  return (
    <span className="rounded bg-gray-100 px-2 py-1 text-xs">
      <span className="text-gray-500">{label}</span> {value}
    </span>
  )
}

/* ---------------- Prescribe form ---------------- */

type PrescribeProps = {
  token: string
  patientId: string
  recordId: string
  onDone: () => void
}

function PrescribeForm({ token, patientId, recordId, onDone }: PrescribeProps) {
  const [medication, setMedication] = useState('')
  const [dosage, setDosage] = useState('')
  const [frequency, setFrequency] = useState('')
  const [days, setDays] = useState('')
  const [instructions, setInstructions] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await createPrescription(token, {
        patient_id: patientId,
        record_id: recordId,
        items: [
          {
            medication_name: medication.trim(),
            dosage: dosage.trim(),
            frequency: frequency.trim(),
            duration_days: Number(days),
            instructions: instructions.trim() || null,
          },
        ],
      })
      showToast('Prescription saved')
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-4">
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-medium text-gray-700">Medication</label>
        <input
          required
          minLength={2}
          className={inputClass}
          value={medication}
          onChange={(e) => setMedication(e.target.value)}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-700">Dosage (500mg)</label>
        <input
          required
          className={inputClass}
          value={dosage}
          onChange={(e) => setDosage(e.target.value)}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-700">Days</label>
        <input
          required
          type="number"
          min={1}
          max={365}
          className={inputClass}
          value={days}
          onChange={(e) => setDays(e.target.value)}
        />
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-medium text-gray-700">
          Frequency (3 times a day)
        </label>
        <input
          required
          className={inputClass}
          value={frequency}
          onChange={(e) => setFrequency(e.target.value)}
        />
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-medium text-gray-700">
          Instructions (optional)
        </label>
        <input
          className={inputClass}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
        />
      </div>
      {error && <p className="text-sm text-red-600 sm:col-span-4">{error}</p>}
      <div className="sm:col-span-4">
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-green-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save prescription'}
        </button>
      </div>
    </form>
  )
}

/* ---------------- Page ---------------- */

export default function Records({ token, user }: Props) {
  const [idInput, setIdInput] = useState('')
  const [patientId, setPatientId] = useState('')
  const [records, setRecords] = useState<MedicalRecord[]>([])
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  const [showForm, setShowForm] = useState(false)
  const [prescribingFor, setPrescribingFor] = useState<string | null>(null)
  const [complaint, setComplaint] = useState('')
  const [symptoms, setSymptoms] = useState('')
  const [diagnosis, setDiagnosis] = useState('')
  const [clinicalNotes, setClinicalNotes] = useState('')
  const [notes, setNotes] = useState('')
  const [bp, setBp] = useState('')
  const [temp, setTemp] = useState('')
  const [pulse, setPulse] = useState('')
  const [resp, setResp] = useState('')
  const [spo2, setSpo2] = useState('')
  const [height, setHeight] = useState('')
  const [weight, setWeight] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const canWrite = user.role === 'doctor'

  useEffect(() => {
    if (!patientId) return
    let cancelled = false
    setLoading(true)
    Promise.all([
      getPatientRecords(token, patientId),
      getPatientPrescriptions(token, patientId),
    ])
      .then(([recs, rxs]) => {
        if (!cancelled) {
          setRecords(recs)
          setPrescriptions(rxs)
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
  }, [token, patientId, refresh])

  function handleSearch(e: FormEvent) {
    e.preventDefault()
    setShowForm(false)
    setPrescribingFor(null)
    setRecords([])
    setPrescriptions([])
    setPatientId(idInput.trim().toUpperCase())
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      await createRecord(token, {
        patient_id: patientId,
        chief_complaint: complaint.trim(),
        symptoms: toList(symptoms),
        diagnosis: diagnosis.trim(),
        clinical_notes: clinicalNotes.trim() || null,
        treatment_notes: notes.trim() || null,
        blood_pressure: bp.trim() || null,
        temperature_c: numOrNull(temp),
        pulse_bpm: numOrNull(pulse),
        respiratory_rate: numOrNull(resp),
        oxygen_saturation: numOrNull(spo2),
        height_cm: numOrNull(height),
        weight_kg: numOrNull(weight),
      })
      setComplaint('')
      setSymptoms('')
      setDiagnosis('')
      setClinicalNotes('')
      setNotes('')
      setBp('')
      setTemp('')
      setPulse('')
      setResp('')
      setSpo2('')
      setHeight('')
      setWeight('')
      setShowForm(false)
      showToast('Medical record saved')
      setRefresh((r) => r + 1)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  async function handleCancelPrescription(id: string) {
    if (!window.confirm('Cancel this prescription?')) return
    try {
      await cancelPrescription(token, id)
      showToast('Prescription cancelled')
      setRefresh((r) => r + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  async function handlePrint(p: Prescription) {
    const w = openPrintWindow()
    if (!w) {
      showToast('Allow pop-ups for this site to print', 'error')
      return
    }
    try {
      const patient = await getPatient(token, patientId)
      await logPrescriptionPrint(token, p.id)
      writePrescription(w, p, patient)
    } catch (err) {
      w.close()
      setError(err instanceof Error ? err.message : 'Could not print')
    }
  }

  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold text-gray-800">Medical records</h2>

      <form onSubmit={handleSearch} className="mb-6 flex gap-3">
        <input
          required
          value={idInput}
          onChange={(e) => setIdInput(e.target.value)}
          placeholder="Patient ID (example: MF-000001)"
          className="w-full max-w-sm rounded border border-gray-300 bg-white px-3 py-2 focus:border-blue-500 focus:outline-none"
        />
        <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          Search
        </button>
      </form>

      {patientId && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-gray-700">
            Patient: <span className="font-mono font-semibold text-blue-700">{patientId}</span>
          </p>
          {canWrite && (
            <button
              onClick={() => setShowForm((s) => !s)}
              className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white"
            >
              {showForm ? 'Close' : '+ New record'}
            </button>
          )}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mb-6 grid gap-4 rounded-xl bg-white p-6 shadow sm:grid-cols-4"
        >
          <div className="sm:col-span-4">
            <label className="mb-1 block text-sm font-medium text-gray-700">Chief complaint</label>
            <input
              required
              minLength={3}
              className={inputClass}
              value={complaint}
              onChange={(e) => setComplaint(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Symptoms (separate with commas)
            </label>
            <input
              placeholder="Fever, Cough, Headache"
              className={inputClass}
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
            />
          </div>

          <p className="text-sm font-medium text-gray-700 sm:col-span-4">Vital signs (optional)</p>
          <div>
            <label className="mb-1 block text-xs text-gray-600">Blood pressure</label>
            <input
              placeholder="120/80"
              pattern="\d{2,3}/\d{2,3}"
              className={inputClass}
              value={bp}
              onChange={(e) => setBp(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-600">Temperature °C</label>
            <input
              type="number"
              step="0.1"
              min={30}
              max={45}
              className={inputClass}
              value={temp}
              onChange={(e) => setTemp(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-600">Pulse (per minute)</label>
            <input
              type="number"
              min={20}
              max={250}
              className={inputClass}
              value={pulse}
              onChange={(e) => setPulse(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-600">Breaths (per minute)</label>
            <input
              type="number"
              min={5}
              max={80}
              className={inputClass}
              value={resp}
              onChange={(e) => setResp(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-600">Oxygen (SpO2 %)</label>
            <input
              type="number"
              min={50}
              max={100}
              className={inputClass}
              value={spo2}
              onChange={(e) => setSpo2(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-600">Height (cm)</label>
            <input
              type="number"
              step="0.1"
              min={31}
              max={250}
              className={inputClass}
              value={height}
              onChange={(e) => setHeight(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-600">Weight (kg)</label>
            <input
              type="number"
              step="0.1"
              min={1}
              max={300}
              className={inputClass}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
          </div>
          <div className="flex items-end text-sm text-gray-500">
            {bmiOf(numOrNull(weight), numOrNull(height)) && (
              <span>BMI {bmiOf(numOrNull(weight), numOrNull(height))}</span>
            )}
          </div>

          <div className="sm:col-span-4">
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Clinical notes (examination findings, optional)
            </label>
            <textarea
              rows={3}
              className={inputClass}
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block text-sm font-medium text-gray-700">Diagnosis</label>
            <input
              required
              minLength={2}
              className={inputClass}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Treatment notes (optional)
            </label>
            <textarea
              rows={3}
              className={inputClass}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {formError && <p className="text-sm text-red-600 sm:col-span-4">{formError}</p>}

          <div className="sm:col-span-4">
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-blue-600 px-5 py-2 font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save record'}
            </button>
          </div>
        </form>
      )}

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {loading && <p className="mb-2 text-sm text-gray-500">Loading...</p>}

      {records.length > 0 && (
        <div className="mb-4 rounded-xl bg-white p-5 shadow">
          <p className="mb-2 text-sm font-semibold text-gray-700">Diagnosis history</p>
          <ul className="space-y-1 text-sm">
            {records.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-x-3">
                <span className="w-24 shrink-0 text-gray-500">{formatDay(r.created_at)}</span>
                <span className="text-gray-900">{r.diagnosis}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-4">
        {records.map((r) => {
          const rxs = prescriptions.filter((p) => p.record_id === r.id)
          const bmi = bmiOf(r.weight_kg, r.height_cm)
          return (
            <div key={r.id} className="rounded-xl bg-white p-5 shadow">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-500">
                <span>{formatDate(r.created_at)}</span>
                <span>{r.doctor_email}</span>
              </div>

              <p className="text-sm text-gray-500">Chief complaint</p>
              <p className="mb-2 text-gray-800">{r.chief_complaint}</p>

              {r.symptoms.length > 0 && (
                <div className="mb-2">
                  <p className="mb-1 text-sm text-gray-500">Symptoms</p>
                  <div className="flex flex-wrap gap-2">
                    {r.symptoms.map((s) => (
                      <span key={s} className="rounded bg-blue-50 px-2 py-1 text-sm text-blue-800">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-sm text-gray-500">Diagnosis</p>
              <p className="mb-2 font-medium text-gray-900">{r.diagnosis}</p>

              {r.clinical_notes && (
                <>
                  <p className="text-sm text-gray-500">Clinical notes</p>
                  <p className="mb-2 whitespace-pre-wrap text-gray-800">{r.clinical_notes}</p>
                </>
              )}
              {r.treatment_notes && (
                <>
                  <p className="text-sm text-gray-500">Treatment notes</p>
                  <p className="mb-2 whitespace-pre-wrap text-gray-800">{r.treatment_notes}</p>
                </>
              )}

              <div className="flex flex-wrap gap-2">
                {r.blood_pressure && <Vital label="BP" value={r.blood_pressure} />}
                {r.temperature_c !== null && <Vital label="Temp" value={`${r.temperature_c} °C`} />}
                {r.pulse_bpm !== null && <Vital label="Pulse" value={`${r.pulse_bpm}/min`} />}
                {r.respiratory_rate !== null && (
                  <Vital label="Breaths" value={`${r.respiratory_rate}/min`} />
                )}
                {r.oxygen_saturation !== null && (
                  <Vital label="SpO2" value={`${r.oxygen_saturation}%`} />
                )}
                {r.height_cm !== null && <Vital label="Height" value={`${r.height_cm} cm`} />}
                {r.weight_kg !== null && <Vital label="Weight" value={`${r.weight_kg} kg`} />}
                {bmi && <Vital label="BMI" value={bmi} />}
              </div>

              <div className="mt-4 border-t pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-700">Prescriptions</p>
                  {canWrite && r.doctor_email === user.email && (
                    <button
                      onClick={() => setPrescribingFor(prescribingFor === r.id ? null : r.id)}
                      className="rounded border border-green-600 px-3 py-1 text-xs text-green-700 hover:bg-green-50"
                    >
                      {prescribingFor === r.id ? 'Close' : '+ Prescribe'}
                    </button>
                  )}
                </div>

                {rxs.length === 0 && <p className="text-sm text-gray-400">No prescriptions</p>}

                {rxs.map((p) => (
                  <div
                    key={p.id}
                    className={`mb-2 rounded-lg border p-3 text-sm ${
                      p.status === 'cancelled' ? 'bg-gray-50 opacity-60' : 'bg-green-50'
                    }`}
                  >
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-gray-500">
                        {formatDate(p.created_at)} · {p.status}
                      </span>
                      {p.status === 'active' && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => handlePrint(p)}
                            className="rounded border border-blue-600 px-2 py-0.5 text-xs text-blue-700 hover:bg-blue-50"
                          >
                            Print
                          </button>
                          {canWrite && p.doctor_email === user.email && (
                            <button
                              onClick={() => handleCancelPrescription(p.id)}
                              className="rounded border border-red-500 px-2 py-0.5 text-xs text-red-600 hover:bg-red-50"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {p.items.map((item, i) => (
                      <p key={i} className="text-gray-800">
                        <span className="font-medium">{item.medication_name}</span> {item.dosage},{' '}
                        {item.frequency}, {item.duration_days} days
                        {item.instructions ? ` (${item.instructions})` : ''}
                      </p>
                    ))}
                  </div>
                ))}

                {prescribingFor === r.id && (
                  <PrescribeForm
                    token={token}
                    patientId={patientId}
                    recordId={r.id}
                    onDone={() => {
                      setPrescribingFor(null)
                      setRefresh((x) => x + 1)
                    }}
                  />
                )}
              </div>
            </div>
          )
        })}
        {patientId && !loading && !error && records.length === 0 && (
          <p className="rounded-xl bg-white p-6 text-center text-gray-500 shadow">
            No records for this patient yet
          </p>
        )}
      </div>
    </div>
  )
}