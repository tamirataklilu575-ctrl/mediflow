from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.audit import audit
from app.deps import require_roles
from app.models.doctor_schedule import DoctorSchedule, WorkingBlock
from app.models.user import Role, User
from app.schemas.schedule import ScheduleIn, ScheduleOut, SlotOut
from app.services.availability import free_slots, get_schedule

router = APIRouter(prefix="/doctors", tags=["doctor schedules"])

CAN_VIEW = require_roles(Role.admin, Role.receptionist, Role.doctor)
CAN_EDIT = require_roles(Role.admin, Role.doctor)


async def get_doctor_or_404(email: str) -> User:
    doctor = await User.find_one(User.email == email.lower())
    if not doctor or doctor.role != Role.doctor or not doctor.is_active:
        raise HTTPException(status_code=404, detail="Doctor not found")
    return doctor


def to_out(email: str, doc: DoctorSchedule | None) -> ScheduleOut:
    if not doc:
        return ScheduleOut(doctor_email=email, slot_minutes=30, blocks=[])
    return ScheduleOut(
        doctor_email=doc.doctor_email,
        slot_minutes=doc.slot_minutes,
        blocks=[b.model_dump() for b in doc.blocks],
        updated_by=doc.updated_by,
        updated_at=doc.updated_at,
    )


@router.get("/{doctor_email}/schedule", response_model=ScheduleOut)
async def read_schedule(doctor_email: str, _user: User = Depends(CAN_VIEW)):
    doctor = await get_doctor_or_404(doctor_email)
    return to_out(doctor.email, await get_schedule(doctor.email))


@router.put("/{doctor_email}/schedule", response_model=ScheduleOut)
async def save_schedule(
    doctor_email: str, data: ScheduleIn, user: User = Depends(CAN_EDIT)
):
    """Admin can edit any doctor's schedule. A doctor can edit only their own."""
    if user.role == Role.doctor and user.email != doctor_email.lower():
        raise HTTPException(status_code=403, detail="You can edit only your own schedule")
    doctor = await get_doctor_or_404(doctor_email)

    blocks = [WorkingBlock(**b.model_dump()) for b in data.blocks]
    doc = await get_schedule(doctor.email)
    if doc:
        doc.slot_minutes = data.slot_minutes
        doc.blocks = blocks
        doc.updated_by = user.email
        doc.updated_at = datetime.now(timezone.utc)
        await doc.save()
    else:
        doc = DoctorSchedule(
            doctor_email=doctor.email,
            slot_minutes=data.slot_minutes,
            blocks=blocks,
            updated_by=user.email,
        )
        await doc.insert()

    await audit(user.email, "schedule_updated", "doctor", doctor.email)
    return to_out(doctor.email, doc)


@router.get("/{doctor_email}/slots", response_model=list[SlotOut])
async def read_slots(
    doctor_email: str,
    day: date = Query(description="Example: 2026-12-21"),
    _user: User = Depends(CAN_VIEW),
):
    """Free appointment times of a doctor on one day. Empty if no schedule is set."""
    doctor = await get_doctor_or_404(doctor_email)
    schedule = await get_schedule(doctor.email)
    if not schedule:
        return []
    return [SlotOut(start=s, end=e) for s, e in await free_slots(schedule, day)]