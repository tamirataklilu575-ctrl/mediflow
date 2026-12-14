from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.core.audit import audit
from app.deps import require_roles
from app.models.medical_history import MedicalHistory
from app.models.patient import Patient
from app.models.user import Role, User

router = APIRouter(
    prefix="/patients/{patient_id}/medical-history", tags=["medical history"]
)

CAN_READ = require_roles(Role.doctor, Role.admin)
CAN_WRITE = require_roles(Role.doctor)

BloodGroup = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]


class HistoryIn(BaseModel):
    blood_group: BloodGroup | None = None
    allergies: list[str] = Field(default_factory=list, max_length=30)
    chronic_conditions: list[str] = Field(default_factory=list, max_length=30)
    past_surgeries: list[str] = Field(default_factory=list, max_length=30)
    family_history: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("allergies", "chronic_conditions", "past_surgeries")
    @classmethod
    def clean_list(cls, items: list[str]) -> list[str]:
        cleaned: list[str] = []
        for item in items:
            item = item.strip()
            if not item:
                continue
            if len(item) > 100:
                raise ValueError("Each entry must be 100 characters or fewer")
            if item.lower() not in [c.lower() for c in cleaned]:
                cleaned.append(item)
        return cleaned


class HistoryOut(HistoryIn):
    updated_by: str | None = None
    updated_at: datetime | None = None


def to_out(doc: MedicalHistory) -> HistoryOut:
    return HistoryOut(
        blood_group=doc.blood_group,
        allergies=doc.allergies,
        chronic_conditions=doc.chronic_conditions,
        past_surgeries=doc.past_surgeries,
        family_history=doc.family_history,
        notes=doc.notes,
        updated_by=doc.updated_by,
        updated_at=doc.updated_at,
    )


async def existing_patient_id(patient_id: str) -> str:
    patient = await Patient.find_one(Patient.patient_id == patient_id.upper())
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    return patient.patient_id


@router.get("", response_model=HistoryOut)
async def get_history(patient_id: str, user: User = Depends(CAN_READ)):
    pid = await existing_patient_id(patient_id)
    doc = await MedicalHistory.find_one(MedicalHistory.patient_id == pid)
    await audit(user.email, "medical_history_viewed", "patient", pid)
    return to_out(doc) if doc else HistoryOut()


@router.put("", response_model=HistoryOut)
async def save_history(patient_id: str, data: HistoryIn, user: User = Depends(CAN_WRITE)):
    pid = await existing_patient_id(patient_id)
    doc = await MedicalHistory.find_one(MedicalHistory.patient_id == pid)
    if doc:
        doc.blood_group = data.blood_group
        doc.allergies = data.allergies
        doc.chronic_conditions = data.chronic_conditions
        doc.past_surgeries = data.past_surgeries
        doc.family_history = data.family_history
        doc.notes = data.notes
        doc.updated_by = user.email
        doc.updated_at = datetime.now(timezone.utc)
        await doc.save()
    else:
        doc = MedicalHistory(
            patient_id=pid,
            blood_group=data.blood_group,
            allergies=data.allergies,
            chronic_conditions=data.chronic_conditions,
            past_surgeries=data.past_surgeries,
            family_history=data.family_history,
            notes=data.notes,
            updated_by=user.email,
        )
        await doc.insert()
    # The log says who changed the history, never what it contains
    await audit(user.email, "medical_history_updated", "patient", pid)
    return to_out(doc)