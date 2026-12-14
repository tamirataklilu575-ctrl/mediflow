from datetime import date, datetime

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr, Field

from app.core.audit import audit
from app.deps import require_roles
from app.models.patient import Patient
from app.models.user import Role, User
from app.models.waiting_entry import WaitingEntry, WaitingStatus

router = APIRouter(prefix="/waiting-list", tags=["waiting list"])

STAFF = require_roles(Role.admin, Role.receptionist)


class WaitingIn(BaseModel):
    patient_id: str
    doctor_email: EmailStr | None = None
    preferred_date: date | None = None
    note: str | None = Field(default=None, max_length=200)


class WaitingStatusIn(BaseModel):
    status: WaitingStatus


class WaitingOut(BaseModel):
    id: str
    patient_id: str
    doctor_email: str | None
    preferred_date: date | None
    note: str | None
    status: WaitingStatus
    created_at: datetime


def to_out(e: WaitingEntry) -> WaitingOut:
    return WaitingOut(
        id=str(e.id),
        patient_id=e.patient_id,
        doctor_email=e.doctor_email,
        preferred_date=e.preferred_date,
        note=e.note,
        status=e.status,
        created_at=e.created_at,
    )


@router.post("", response_model=WaitingOut, status_code=201)
async def add_to_waiting_list(data: WaitingIn, user: User = Depends(STAFF)):
    patient = await Patient.find_one(Patient.patient_id == data.patient_id.upper())
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    doctor_email = None
    if data.doctor_email:
        doctor = await User.find_one(User.email == data.doctor_email.lower())
        if not doctor or doctor.role != Role.doctor or not doctor.is_active:
            raise HTTPException(status_code=404, detail="Doctor not found")
        doctor_email = doctor.email

    already = await WaitingEntry.find_one(
        WaitingEntry.patient_id == patient.patient_id,
        WaitingEntry.doctor_email == doctor_email,
        WaitingEntry.status == WaitingStatus.waiting,
    )
    if already:
        raise HTTPException(status_code=409, detail="This patient is already on the waiting list")

    entry = WaitingEntry(
        patient_id=patient.patient_id,
        doctor_email=doctor_email,
        preferred_date=data.preferred_date,
        note=data.note,
        created_by=user.email,
    )
    await entry.insert()
    await audit(user.email, "waiting_list_added", "patient", patient.patient_id)
    return to_out(entry)


@router.get("", response_model=list[WaitingOut])
async def list_waiting(
    status: WaitingStatus = Query(default=WaitingStatus.waiting),
    _user: User = Depends(STAFF),
):
    """Oldest first, so the patient who waited longest is served first."""
    entries = (
        await WaitingEntry.find(WaitingEntry.status == status)
        .sort("created_at")
        .limit(100)
        .to_list()
    )
    return [to_out(e) for e in entries]


@router.patch("/{entry_id}/status", response_model=WaitingOut)
async def update_waiting_status(
    entry_id: PydanticObjectId, data: WaitingStatusIn, user: User = Depends(STAFF)
):
    entry = await WaitingEntry.get(entry_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    if entry.status != WaitingStatus.waiting:
        raise HTTPException(status_code=400, detail="This entry is already closed")
    if data.status == WaitingStatus.waiting:
        raise HTTPException(status_code=400, detail="Choose booked or cancelled")

    entry.status = data.status
    await entry.save()
    await audit(user.email, f"waiting_list_{data.status.value}", "patient", entry.patient_id)
    return to_out(entry)