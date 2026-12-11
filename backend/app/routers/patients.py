import re

from beanie.operators import Or, RegEx
from fastapi import APIRouter, Depends, HTTPException, Query
from pymongo import ReturnDocument

from app.core import database
from app.core.config import settings
from app.deps import require_roles
from app.models.patient import Patient
from app.models.user import Role, User
from app.schemas.patient import PatientCreate, PatientOut

router = APIRouter(prefix="/patients", tags=["patients"])

# Who is allowed to do what
CAN_REGISTER = require_roles(Role.admin, Role.receptionist)
CAN_VIEW = require_roles(Role.admin, Role.receptionist, Role.doctor)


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
    return to_out(patient)


@router.get("", response_model=list[PatientOut])
async def search_patients(
    q: str | None = Query(default=None, description="Name, phone or patient ID"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    _user: User = Depends(CAN_VIEW),
):
    if q and q.strip():
        text = re.escape(q.strip())
        query = Patient.find(
            Or(
                RegEx(Patient.first_name, text, options="i"),
                RegEx(Patient.last_name, text, options="i"),
                RegEx(Patient.phone, text),
                RegEx(Patient.patient_id, text, options="i"),
            )
        )
    else:
        query = Patient.find_all()
    patients = await query.sort("-created_at").skip(skip).limit(limit).to_list()
    return [to_out(p) for p in patients]


@router.get("/{patient_id}", response_model=PatientOut)
async def get_patient(patient_id: str, _user: User = Depends(CAN_VIEW)):
    patient = await Patient.find_one(Patient.patient_id == patient_id.upper())
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    return to_out(patient)
