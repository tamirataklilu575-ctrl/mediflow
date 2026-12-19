export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

export type User = {
  id: string
  email: string
  full_name: string
  role: 'admin' | 'doctor' | 'receptionist'
  is_active: boolean
}

export type Patient = {
  patient_id: string
  first_name: string
  last_name: string
  gender: 'male' | 'female'
  date_of_birth: string
  phone: string
  address: string | null
  emergency_contact: string | null
}

export type PatientInput = {
  first_name: string
  last_name: string
  gender: 'male' | 'female'
  date_of_birth: string
  phone: string
  address: string | null
  emergency_contact: string | null
}

async function request<T>(
  path: string,
  token: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  if (!res.ok) {
    let message = 'Request failed'
    try {
      const data = await res.json()
      if (typeof data.detail === 'string') {
        message = data.detail
      } else if (Array.isArray(data.detail)) {
        message = data.detail
          .map((d: { loc: (string | number)[]; msg: string }) => {
            return `${d.loc[d.loc.length - 1]}: ${d.msg}`
          })
          .join(', ')
      }
    } catch {
      // ignore
    }
    throw new Error(message)
  }
  return res.json()
}

export async function login(email: string, password: string): Promise<string> {
  const body = new URLSearchParams({ username: email, password })
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  if (!res.ok) {
      throw new Error(
      res.status === 401
        ? 'Incorrect email or password'
        : res.status === 429
          ? 'Too many failed attempts. Try again in 15 minutes.'
          : 'Server error',
    )
  }
  const data = await res.json()
  return data.access_token
}

export function getMe(token: string): Promise<User> {
  return request<User>('/auth/me', token)
}

export function listPatients(token: string, query: string): Promise<Patient[]> {
  const params = new URLSearchParams()
  if (query.trim()) params.set('q', query.trim())
  return request<Patient[]>(`/patients?${params.toString()}`, token)
}

export function createPatient(token: string, data: PatientInput): Promise<Patient> {
  return request<Patient>('/patients', token, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export type Appointment = {
  id: string
  patient_id: string
  doctor_email: string
  start_time: string
  end_time: string
  reason: string | null
    status: 'scheduled' | 'completed' | 'cancelled' | 'no_show'
}

export type AppointmentInput = {
  patient_id: string
  doctor_email: string
  start_time: string
  duration_minutes: number
  reason: string | null
}

export function listDoctors(token: string): Promise<User[]> {
  return request<User[]>('/users/doctors', token)
}

export function listAppointments(token: string, day: string): Promise<Appointment[]> {
  return request<Appointment[]>(`/appointments?day=${day}`, token)
}

export function bookAppointment(token: string, data: AppointmentInput): Promise<Appointment> {
  return request<Appointment>('/appointments', token, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function setAppointmentStatus(
  token: string,
  id: string,
  status: 'completed' | 'cancelled' | 'no_show',
): Promise<Appointment> {
  return request<Appointment>(`/appointments/${id}/status`, token, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export type MedicalRecord = {
  id: string
  patient_id: string
  doctor_email: string
  appointment_id: string | null
  chief_complaint: string
  symptoms: string[]
  diagnosis: string
  clinical_notes: string | null
  treatment_notes: string | null
  blood_pressure: string | null
  temperature_c: number | null
  pulse_bpm: number | null
  respiratory_rate: number | null
  oxygen_saturation: number | null
  height_cm: number | null
  weight_kg: number | null
  created_at: string
}

export type RecordInput = {
  patient_id: string
  chief_complaint: string
  symptoms: string[]
  diagnosis: string
  clinical_notes: string | null
  treatment_notes: string | null
  blood_pressure: string | null
  temperature_c: number | null
  pulse_bpm: number | null
  respiratory_rate: number | null
  oxygen_saturation: number | null
  height_cm: number | null
  weight_kg: number | null
}

export function getPatientRecords(token: string, patientId: string): Promise<MedicalRecord[]> {
  return request<MedicalRecord[]>(`/records/patient/${encodeURIComponent(patientId)}`, token)
}

export function createRecord(token: string, data: RecordInput): Promise<MedicalRecord> {
  return request<MedicalRecord>('/records', token, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export type PrescriptionItem = {
  medication_name: string
  dosage: string
  frequency: string
  duration_days: number
  instructions: string | null
}

export type Prescription = {
  id: string
  patient_id: string
  doctor_email: string
  record_id: string
  items: PrescriptionItem[]
  status: 'active' | 'cancelled'
  created_at: string
}

export function getPatientPrescriptions(token: string, patientId: string): Promise<Prescription[]> {
  return request<Prescription[]>(`/prescriptions/patient/${encodeURIComponent(patientId)}`, token)
}

export function createPrescription(
  token: string,
  data: { patient_id: string; record_id: string; items: PrescriptionItem[] },
): Promise<Prescription> {
  return request<Prescription>('/prescriptions', token, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function cancelPrescription(token: string, id: string): Promise<Prescription> {
  return request<Prescription>(`/prescriptions/${id}/cancel`, token, { method: 'PATCH' })
}

export type PaymentMethod = 'cash' | 'mobile_money' | 'card' | 'bank_transfer'

export type InvoiceItem = {
  description: string
  quantity: number
  unit_price: number
}

export type Payment = {
  amount: number
  method: PaymentMethod
  received_by: string
  paid_at: string
  kind: 'payment' | 'refund'
  reason: string | null
}

export type Invoice = {
  id: string
  invoice_number: string
  patient_id: string
  items: InvoiceItem[]
  total: number
  paid_amount: number
  refunded_amount: number
  balance: number
  status: 'unpaid' | 'partial' | 'paid' | 'cancelled'
  payments: Payment[]
  created_at: string
}

export function getPatientInvoices(token: string, patientId: string): Promise<Invoice[]> {
  return request<Invoice[]>(`/billing/invoices/patient/${encodeURIComponent(patientId)}`, token)
}

export function createInvoice(
  token: string,
  data: { patient_id: string; items: InvoiceItem[] },
): Promise<Invoice> {
  return request<Invoice>('/billing/invoices', token, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function addPayment(
  token: string,
  invoiceNumber: string,
  data: { amount: number; method: PaymentMethod },
): Promise<Invoice> {
  return request<Invoice>(`/billing/invoices/${invoiceNumber}/payments`, token, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function cancelInvoice(token: string, invoiceNumber: string): Promise<Invoice> {
  return request<Invoice>(`/billing/invoices/${invoiceNumber}/cancel`, token, {
    method: 'PATCH',
  })
}

export type DailySummary = {
  day: string
  patients_registered: number
  appointments: Record<string, number>
  invoices_created: number
  total_billed: number
  payments_received: number
  refunds_total: number
  net_revenue: number
  expenses_total: number
  payments_by_method: Record<string, number>
  outstanding_balance: number
}

export function getDailySummary(token: string, day: string): Promise<DailySummary> {
  return request<DailySummary>(`/reports/daily?day=${day}`, token)
}

export type StaffInput = {
  email: string
  full_name: string
  password: string
  role: 'admin' | 'doctor' | 'receptionist'
}

export function listUsers(token: string): Promise<User[]> {
  return request<User[]>('/users', token)
}

export function createUser(token: string, data: StaffInput): Promise<User> {
  return request<User>('/users', token, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function setUserActive(token: string, id: string, isActive: boolean): Promise<User> {
  return request<User>(`/users/${id}/active`, token, {
    method: 'PATCH',
    body: JSON.stringify({ is_active: isActive }),
  })
}

export type AuditEntry = {
  id: string
  user_email: string
  action: string
  target_type: string | null
  target_id: string | null
  detail: string | null
  created_at: string
}

export function listAuditLogs(
  token: string,
  filters: { action: string; email: string; skip: number },
): Promise<AuditEntry[]> {
  const params = new URLSearchParams({ skip: String(filters.skip), limit: '50' })
  if (filters.action) params.set('action', filters.action)
  if (filters.email.trim()) params.set('user_email', filters.email.trim())
  return request<AuditEntry[]>(`/audit?${params.toString()}`, token)
}

export type PatientPatch = Partial<PatientInput>

export function listPatientsPage(
  token: string,
  opts: { query: string; gender: string; skip: number; limit: number },
): Promise<Patient[]> {
  const params = new URLSearchParams({
    skip: String(opts.skip),
    limit: String(opts.limit),
  })
  if (opts.query.trim()) params.set('q', opts.query.trim())
  if (opts.gender) params.set('gender', opts.gender)
  return request<Patient[]>(`/patients?${params.toString()}`, token)
}

export function countPatients(
  token: string,
  query: string,
  gender: string,
): Promise<{ total: number }> {
  const params = new URLSearchParams()
  if (query.trim()) params.set('q', query.trim())
  if (gender) params.set('gender', gender)
  return request<{ total: number }>(`/patients/count?${params.toString()}`, token)
}

export function getPatient(token: string, patientId: string): Promise<Patient> {
  return request<Patient>(`/patients/${encodeURIComponent(patientId)}`, token)
}

export function updatePatient(
  token: string,
  patientId: string,
  data: PatientPatch,
): Promise<Patient> {
  return request<Patient>(`/patients/${encodeURIComponent(patientId)}`, token, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export type MedicalHistory = {
  blood_group: string | null
  allergies: string[]
  chronic_conditions: string[]
  past_surgeries: string[]
  family_history: string | null
  notes: string | null
  updated_by: string | null
  updated_at: string | null
}

export type MedicalHistoryInput = {
  blood_group: string | null
  allergies: string[]
  chronic_conditions: string[]
  past_surgeries: string[]
  family_history: string | null
  notes: string | null
}

export function getMedicalHistory(token: string, patientId: string): Promise<MedicalHistory> {
  return request<MedicalHistory>(
    `/patients/${encodeURIComponent(patientId)}/medical-history`,
    token,
  )
}

export function saveMedicalHistory(
  token: string,
  patientId: string,
  data: MedicalHistoryInput,
): Promise<MedicalHistory> {
  return request<MedicalHistory>(
    `/patients/${encodeURIComponent(patientId)}/medical-history`,
    token,
    { method: 'PUT', body: JSON.stringify(data) },
  )
}

export type Visit = {
  kind: 'appointment' | 'record'
  when: string
  doctor_email: string
  status: string | null
  summary: string | null
}

export function getVisits(token: string, patientId: string): Promise<Visit[]> {
  return request<Visit[]>(`/patients/${encodeURIComponent(patientId)}/visits`, token)
}

export type Slot = { start: string; end: string }

export type WorkingBlock = { weekday: number; start: string; end: string }

export type Schedule = {
  doctor_email: string
  slot_minutes: number
  blocks: WorkingBlock[]
  updated_by: string | null
  updated_at: string | null
}

export function getSchedule(token: string, doctorEmail: string): Promise<Schedule> {
  return request<Schedule>(`/doctors/${encodeURIComponent(doctorEmail)}/schedule`, token)
}

export function saveSchedule(
  token: string,
  doctorEmail: string,
  data: { slot_minutes: number; blocks: WorkingBlock[] },
): Promise<Schedule> {
  return request<Schedule>(`/doctors/${encodeURIComponent(doctorEmail)}/schedule`, token, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export function getSlots(token: string, doctorEmail: string, day: string): Promise<Slot[]> {
  return request<Slot[]>(
    `/doctors/${encodeURIComponent(doctorEmail)}/slots?day=${day}`,
    token,
  )
}

export function listAppointmentsRange(
  token: string,
  day: string,
  days: number,
): Promise<Appointment[]> {
  return request<Appointment[]>(`/appointments?day=${day}&days=${days}`, token)
}

export function rescheduleAppointment(
  token: string,
  id: string,
  startTime: string,
  minutes: number,
): Promise<Appointment> {
  return request<Appointment>(`/appointments/${id}/reschedule`, token, {
    method: 'PATCH',
    body: JSON.stringify({ start_time: startTime, duration_minutes: minutes }),
  })
}

export type WaitingEntry = {
  id: string
  patient_id: string
  doctor_email: string | null
  preferred_date: string | null
  note: string | null
  status: 'waiting' | 'booked' | 'cancelled'
  created_at: string
}

export function listWaiting(token: string, status: string): Promise<WaitingEntry[]> {
  return request<WaitingEntry[]>(`/waiting-list?status=${status}`, token)
}

export function addWaiting(
  token: string,
  data: {
    patient_id: string
    doctor_email: string | null
    preferred_date: string | null
    note: string | null
  },
): Promise<WaitingEntry> {
  return request<WaitingEntry>('/waiting-list', token, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function setWaitingStatus(
  token: string,
  id: string,
  status: 'booked' | 'cancelled',
): Promise<WaitingEntry> {
  return request<WaitingEntry>(`/waiting-list/${id}/status`, token, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function logPrescriptionPrint(token: string, id: string): Promise<{ logged: boolean }> {
  return request<{ logged: boolean }>(`/prescriptions/${id}/print`, token, {
    method: 'POST',
  })
}

export function listInvoices(token: string, status: 'unpaid' | 'partial'): Promise<Invoice[]> {
  return request<Invoice[]>(`/billing/invoices?status=${status}&limit=100`, token)
}

export function addRefund(
  token: string,
  invoiceNumber: string,
  data: { amount: number; method: PaymentMethod; reason: string },
): Promise<Invoice> {
  return request<Invoice>(`/billing/invoices/${invoiceNumber}/refunds`, token, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export type Expense = {
  id: string
  description: string
  category: string
  amount: number
  spent_on: string
  recorded_by: string
  voided: boolean
  void_reason: string | null
}

export function listExpenses(token: string, month: string): Promise<Expense[]> {
  return request<Expense[]>(`/expenses?month=${month}`, token)
}

export function addExpense(
  token: string,
  data: { description: string; category: string; amount: number; spent_on: string },
): Promise<Expense> {
  return request<Expense>('/expenses', token, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function voidExpense(token: string, id: string, reason: string): Promise<Expense> {
  return request<Expense>(`/expenses/${id}/void`, token, {
    method: 'PATCH',
    body: JSON.stringify({ reason }),
  })
}

export type DayPoint = {
  day: string
  collected: number
  refunded: number
  expenses: number
}

export type MonthlySummary = {
  month: string
  invoices_created: number
  total_billed: number
  collected: number
  refunded: number
  net_revenue: number
  expenses_total: number
  profit: number
  payments_by_method: Record<string, number>
  expenses_by_category: Record<string, number>
  outstanding_balance: number
  daily: DayPoint[]
}

export function getMonthlySummary(token: string, month: string): Promise<MonthlySummary> {
  return request<MonthlySummary>(`/reports/monthly?month=${month}`, token)
}

export type ScheduleItem = {
  id: string
  start_time: string
  end_time: string
  patient_id: string
  patient_name: string | null
  doctor_email: string
  reason: string | null
  status: 'scheduled' | 'completed' | 'cancelled' | 'no_show'
}

export type DayCount = { day: string; count: number }

export type Dashboard = {
  day: string
  role: 'admin' | 'doctor' | 'receptionist'
  appointments: Record<string, number>
  schedule: ScheduleItem[]
  week: DayCount[]
  patients_registered_today: number | null
  waiting_count: number | null
  outstanding_balance: number | null
  net_revenue_today: number | null
}

export function getDashboard(token: string): Promise<Dashboard> {
  return request<Dashboard>('/dashboard', token)
}