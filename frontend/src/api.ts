export const API_URL = 'http://localhost:8000'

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
    throw new Error(res.status === 401 ? 'Incorrect email or password' : 'Server error')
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
  status: 'scheduled' | 'completed' | 'cancelled'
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
  status: 'completed' | 'cancelled',
): Promise<Appointment> {
  return request<Appointment>(`/appointments/${id}/status`, token, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}