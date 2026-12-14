import re
from datetime import datetime

from beanie.operators import Or, RegEx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from pymongo import ReturnDocument

from app.core import database
from app.core.audit import audit
from app.core.config import settings
from app.deps import require_roles
from app.models.appointment import Appointment
from app.models.medical_record import MedicalRecord
from app.models.patient import Gender, Patient
from app.models.user import Role, User
from app.schemas.patient import PatientCount, PatientCreate, PatientOut, PatientUpdate

router = APIRouter(prefix="/patients", tags=["patients"])

# Who is allowed to do what
CAN_REGISTER = require_roles(Role.admin, Role.receptionist)
CAN_VIEW = require_roles(Role.admin, Role.receptionist, Role.doctor)


class VisitItem(BaseModel):
    kind: str  # "appointment" or "record"
    when: datetime
    doctor_email: str
    status: str | None = None
    summary: str | None = None


def to_out(p: Patient) -> PatientOut:
    return PatientOut(
        patient_id=p.patient_id,
        first_name=p.first_name,
        last_name=p.last_name,
        gender=p.gender,
        date_of_birth=p.date_of_birth,
        phone=p.phone,
        address=p.address,
        emergency_contact=p.emergency_contact,
    )


async def next_patient_id() -> str:
    """Safe counter: every call gives a new number (MF-000001, MF-000002, ...)."""
    counters = database.client[settings.mongodb_db_name]["counters"]
    doc = await counters.find_one_and_update(
        {"_id": "patient"},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return f"MF-{doc['seq']:06d}"


async def get_patient_or_404(patient_id: str) -> Patient:
    patient = await Patient.find_one(Patient.patient_id == patient_id.upper())
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    return patient


def search_conditions(q: str | None, gender: Gender | None) -> list:
    conditions = []
    if q and q.strip():
        text = re.escape(q.strip())
        conditions.append(
            Or(
                RegEx(Patient.first_name, text, options="i"),
                RegEx(Patient.last_name, text, options="i"),
                RegEx(Patient.phone, text),
                RegEx(Patient.patient_id, text, options="i"),
            )
        )
    if gender:
        conditions.append(Patient.gender == gender)
    return conditions


@router.post("", response_model=PatientOut, status_code=201)
async def register_patient(data: PatientCreate, user: User = Depends(CAN_REGISTER)):
    patient = Patient(
        patient_id=await next_patient_id(),
        first_name=data.first_name.strip(),
        last_name=data.last_name.strip(),
        gender=data.gender,
        date_of_birth=data.date_of_birth,
        phone=data.phone.strip(),
        address=data.address,
        emergency_contact=data.emergency_contact,
        created_by=user.email,
    )
    await patient.insert()
    await audit(user.email, "patient_registered", "patient", patient.patient_id)
    return to_out(patient)


@router.get("", response_model=list[PatientOut])
async def search_patients(
    q: str | None = Query(default=None, description="Name, phone or patient ID"),
    gender: Gender | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    _user: User = Depends(CAN_VIEW),
):
    patients = (
        await Patient.find(*search_conditions(q, gender))
        .sort("-created_at")
        .skip(skip)
        .limit(limit)
        .to_list()
    )
    return [to_out(p) for p in patients]


# This route must stay above "/{patient_id}"
@router.get("/count", response_model=PatientCount)
async def count_patients(
    q: str | None = Query(default=None),
    gender: Gender | None = Query(default=None),
    _user: User = Depends(CAN_VIEW),
):
    total = await Patient.find(*search_conditions(q, gender)).count()
    return PatientCount(total=total)


@router.get("/{patient_id}", response_model=PatientOut)
async def get_patient(patient_id: str, _user: User = Depends(CAN_VIEW)):
    return to_out(await get_patient_or_404(patient_id))


@router.patch("/{patient_id}", response_model=PatientOut)
async def update_patient(
    patient_id: str, data: PatientUpdate, user: User = Depends(CAN_REGISTER)
):
    patient = await get_patient_or_404(patient_id)

    changed: list[str] = []
    for field, value in data.model_dump(exclude_unset=True).items():
        if field in ("address", "emergency_contact"):
            value = value.strip() if isinstance(value, str) and value.strip() else None
        elif value is None:
            continue  # required fields cannot be emptied
        elif isinstance(value, str):
            value = value.strip()
        setattr(patient, field, value)
        changed.append(field)

    if not changed:
        raise HTTPException(status_code=400, detail="Nothing to change")

    await patient.save()
    # The log names the fields that changed, never their values
    await audit(user.email, "patient_updated", "patient", patient.patient_id, ", ".join(changed))
    return to_out(patient)


@router.get("/{patient_id}/visits", response_model=list[VisitItem])
async def patient_visits(patient_id: str, user: User = Depends(CAN_VIEW)):
    """Appointments for everyone allowed here; medical records only for doctors and admins."""
    patient = await get_patient_or_404(patient_id)

    items: list[VisitItem] = []
    appointments = await Appointment.find(
        Appointment.patient_id == patient.patient_id
    ).to_list()
    for a in appointments:
        items.append(
            VisitItem(
                kind="appointment",
                when=a.start_time,
                doctor_email=a.doctor_email,
                status=a.status.value,
                summary=a.reason,
            )
        )

    if user.role in (Role.doctor, Role.admin):
        records = await MedicalRecord.find(
            MedicalRecord.patient_id == patient.patient_id
        ).to_list()
        for r in records:
            items.append(
                VisitItem(
                    kind="record",
                    when=r.created_at,
                    doctor_email=r.doctor_email,
                    summary=r.diagnosis,
                )
            )
        await audit(user.email, "visits_viewed", "patient", patient.patient_id)

    items.sort(key=lambda i: i.when, reverse=True)
    return items