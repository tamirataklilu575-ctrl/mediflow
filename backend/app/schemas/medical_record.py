from datetime import datetime

from beanie import PydanticObjectId
from pydantic import BaseModel, Field


class RecordCreate(BaseModel):
    patient_id: str
    appointment_id: PydanticObjectId | None = None
    chief_complaint: str = Field(min_length=3, max_length=300)
    diagnosis: str = Field(min_length=2, max_length=300)
    treatment_notes: str | None = Field(default=None, max_length=2000)
    blood_pressure: str | None = Field(default=None, pattern=r"^\d{2,3}/\d{2,3}$")
    temperature_c: float | None = Field(default=None, ge=30, le=45)
    weight_kg: float | None = Field(default=None, gt=0, le=300)


class RecordUpdate(BaseModel):
    chief_complaint: str | None = Field(default=None, min_length=3, max_length=300)
    diagnosis: str | None = Field(default=None, min_length=2, max_length=300)
    treatment_notes: str | None = Field(default=None, max_length=2000)


class RecordOut(BaseModel):
    id: str
    patient_id: str
    doctor_email: str
    appointment_id: str | None
    chief_complaint: str
    diagnosis: str
    treatment_notes: str | None
    blood_pressure: str | None
    temperature_c: float | None
    weight_kg: float | None
    created_at: datetime