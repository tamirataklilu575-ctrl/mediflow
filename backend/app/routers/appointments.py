from datetime import date, datetime, time, timedelta

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, Query

from app.deps import require_roles
from app.models.appointment import Appointment, AppointmentStatus
from app.models.patient import Patient
from app.models.user import Role, User
from app.schemas.appointment import AppointmentCreate, AppointmentOut, StatusUpdate

router = APIRouter(prefix="/appointments", tags=["appointments"])

CAN_BOOK = require_roles(Role.admin, Role.receptionist)
CAN_VIEW = require_roles(Role.admin, Role.receptionist, Role.doctor)


def to_out(a: Appointment) -> AppointmentOut:
    return AppointmentOut(
        id=str(a.id),
        patient_id=a.patient_id,
        doctor_email=a.doctor_email,
        start_time=a.start_time,
        end_time=a.end_time,
        reason=a.reason,
        status=a.status,
    )


@router.post("", response_model=AppointmentOut, status_code=201)
async def book_appointment(data: AppointmentCreate, user: User = Depends(CAN_BOOK)):
    start = data.start_time.replace(tzinfo=None)  # clinic local time
    if start <= datetime.now():
        raise HTTPException(status_code=400, detail="Appointment time must be in the future")
    end = start + timedelta(minutes=data.duration_minutes)

    patient = await Patient.find_one(Patient.patient_id == data.patient_id.upper())
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    doctor = await User.find_one(User.email == data.doctor_email.lower())
    if not doctor or doctor.role != Role.doctor or not doctor.is_active:
        raise HTTPException(status_code=404, detail="Doctor not found")

    clash = await Appointment.find_one(
        Appointment.doctor_email == doctor.email,
        Appointment.status == AppointmentStatus.scheduled,
        Appointment.start_time < end,
        Appointment.end_time > start,
    )
    if clash:
        raise HTTPException(status_code=409, detail="Doctor already has an appointment at this time")

    appointment = Appointment(
        patient_id=patient.patient_id,
        doctor_email=doctor.email,
        start_time=start,
        end_time=end,
        reason=data.reason,
        created_by=user.email,
    )
    await appointment.insert()
    return to_out(appointment)


@router.get("", response_model=list[AppointmentOut])
async def list_appointments(
    day: date | None = Query(default=None, description="Example: 2026-12-15"),
    doctor_email: str | None = Query(default=None),
    user: User = Depends(CAN_VIEW),
):
    if user.role == Role.doctor:
        doctor_email = user.email  # a doctor sees only their own appointments

    conditions = []
    if doctor_email:
        conditions.append(Appointment.doctor_email == doctor_email.lower())
    if day:
        day_start = datetime.combine(day, time.min)
        conditions.append(Appointment.start_time >= day_start)
        conditions.append(Appointment.start_time < day_start + timedelta(days=1))

    items = await Appointment.find(*conditions).sort("start_time").limit(200).to_list()
    return [to_out(a) for a in items]


@router.patch("/{appointment_id}/status", response_model=AppointmentOut)
async def update_status(
    appointment_id: PydanticObjectId,
    data: StatusUpdate,
    user: User = Depends(CAN_VIEW),
):
    appointment = await Appointment.get(appointment_id)
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if user.role == Role.doctor and appointment.doctor_email != user.email:
        raise HTTPException(status_code=403, detail="This is not your appointment")
    if appointment.status != AppointmentStatus.scheduled:
        raise HTTPException(status_code=400, detail="Only scheduled appointments can be changed")
    if data.status == AppointmentStatus.scheduled:
        raise HTTPException(status_code=400, detail="Choose completed or cancelled")

    appointment.status = data.status
    await appointment.save()
    return to_out(appointment)