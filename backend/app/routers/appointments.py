from datetime import date, datetime, time, timedelta

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.audit import audit
from app.core.clinic_time import clinic_now
from app.deps import require_roles
from app.models.appointment import Appointment, AppointmentStatus
from app.models.patient import Patient
from app.models.user import Role, User
from app.schemas.appointment import (
    AppointmentCreate,
    AppointmentOut,
    RescheduleIn,
    StatusUpdate,
)
from app.services.availability import fits_schedule, get_schedule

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


async def ensure_slot_is_free(
    doctor_email: str,
    start: datetime,
    end: datetime,
    ignore_id: PydanticObjectId | None = None,
) -> None:
    """Checks the doctor's working hours (if a schedule exists) and double booking."""
    schedule = await get_schedule(doctor_email)
    if schedule and not fits_schedule(schedule, start, end):
        raise HTTPException(status_code=400, detail="Doctor is not available at this time")

    clashes = await Appointment.find(
        Appointment.doctor_email == doctor_email,
        Appointment.status == AppointmentStatus.scheduled,
        Appointment.start_time < end,
        Appointment.end_time > start,
    ).to_list()
    if any(c.id != ignore_id for c in clashes):
        raise HTTPException(
            status_code=409, detail="Doctor already has an appointment at this time"
        )


@router.post("", response_model=AppointmentOut, status_code=201)
async def book_appointment(data: AppointmentCreate, user: User = Depends(CAN_BOOK)):
    start = data.start_time.replace(tzinfo=None)  # clinic local time
    if start <= clinic_now():
        raise HTTPException(status_code=400, detail="Appointment time must be in the future")
    end = start + timedelta(minutes=data.duration_minutes)

    patient = await Patient.find_one(Patient.patient_id == data.patient_id.upper())
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    doctor = await User.find_one(User.email == data.doctor_email.lower())
    if not doctor or doctor.role != Role.doctor or not doctor.is_active:
        raise HTTPException(status_code=404, detail="Doctor not found")

    await ensure_slot_is_free(doctor.email, start, end)

    appointment = Appointment(
        patient_id=patient.patient_id,
        doctor_email=doctor.email,
        start_time=start,
        end_time=end,
        reason=data.reason,
        created_by=user.email,
    )
    await appointment.insert()
    await audit(user.email, "appointment_booked", "appointment", str(appointment.id), patient.patient_id)
    return to_out(appointment)


@router.get("", response_model=list[AppointmentOut])
async def list_appointments(
    day: date | None = Query(default=None, description="First day, example: 2026-12-15"),
    days: int = Query(default=1, ge=1, le=31, description="How many days from the first day"),
    doctor_email: str | None = Query(default=None),
    user: User = Depends(CAN_VIEW),
):
    if user.role == Role.doctor:
        doctor_email = user.email  # a doctor sees only their own appointments

    conditions = []
    if doctor_email:
        conditions.append(Appointment.doctor_email == doctor_email.lower())
    if day:
        range_start = datetime.combine(day, time.min)
        conditions.append(Appointment.start_time >= range_start)
        conditions.append(Appointment.start_time < range_start + timedelta(days=days))

    items = await Appointment.find(*conditions).sort("start_time").limit(500).to_list()
    return [to_out(a) for a in items]


@router.patch("/{appointment_id}/reschedule", response_model=AppointmentOut)
async def reschedule_appointment(
    appointment_id: PydanticObjectId,
    data: RescheduleIn,
    user: User = Depends(CAN_BOOK),
):
    appointment = await Appointment.get(appointment_id)
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if appointment.status != AppointmentStatus.scheduled:
        raise HTTPException(status_code=400, detail="Only scheduled appointments can be moved")

    start = data.start_time.replace(tzinfo=None)
    if start <= clinic_now():
        raise HTTPException(status_code=400, detail="Appointment time must be in the future")

    minutes = data.duration_minutes or int(
        (appointment.end_time - appointment.start_time).total_seconds() // 60
    )
    end = start + timedelta(minutes=minutes)

    await ensure_slot_is_free(appointment.doctor_email, start, end, ignore_id=appointment.id)

    appointment.start_time = start
    appointment.end_time = end
    await appointment.save()
    await audit(
        user.email, "appointment_rescheduled", "appointment", str(appointment.id), appointment.patient_id
    )
    return to_out(appointment)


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
        raise HTTPException(status_code=400, detail="Choose completed, cancelled or no_show")
    if data.status == AppointmentStatus.completed and user.role == Role.receptionist:
        raise HTTPException(
            status_code=403, detail="Only a doctor or an admin can complete an appointment"
        )

    appointment.status = data.status
    await appointment.save()
    await audit(
        user.email,
        f"appointment_{data.status.value}",
        "appointment",
        str(appointment.id),
        appointment.patient_id,
    )
    return to_out(appointment)