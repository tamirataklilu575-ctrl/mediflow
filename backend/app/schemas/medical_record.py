from datetime import datetime

from beanie import PydanticObjectId
from pydantic import BaseModel, Field, field_validator


def _clean_symptoms(items: list[str] | None) -> list[str] | None:
    if items is None:
        return None
    cleaned: list[str] = []
    for item in items:
        item = item.strip()
        if not item:
            continue
        if len(item) > 100:
            raise ValueError("Each symptom must be 100 characters or fewer")
        if item.lower() not in [c.lower() for c in cleaned]:
            cleaned.append(item)
    return cleaned


class RecordCreate(BaseModel):
    patient_id: str
    appointment_id: PydanticObjectId | None = None
    chief_complaint: str = Field(min_length=3, max_length=300)
    symptoms: list[str] = Field(default_factory=list, max_length=20)
    diagnosis: str = Field(min_length=2, max_length=300)
    clinical_notes: str | None = Field(default=None, max_length=3000)
    treatment_notes: str | None = Field(default=None, max_length=2000)
    blood_pressure: str | None = Field(default=None, pattern=r"^\d{2,3}/\d{2,3}$")
    temperature_c: float | None = Field(default=None, ge=30, le=45)
    pulse_bpm: int | None = Field(default=None, ge=20, le=250)
    respiratory_rate: int | None = Field(default=None, ge=5, le=80)
    oxygen_saturation: int | None = Field(default=None, ge=50, le=100)
    height_cm: float | None = Field(default=None, gt=30, le=250)
    weight_kg: float | None = Field(default=None, gt=0, le=300)

    @field_validator("symptoms")
    @classmethod
    def clean_symptoms(cls, items: list[str]) -> list[str]:
        return _clean_symptoms(items) or []


class RecordUpdate(BaseModel):
    chief_complaint: str | None = Field(default=None, min_length=3, max_length=300)
    symptoms: list[str] | None = Field(default=None, max_length=20)
    diagnosis: str | None = Field(default=None, min_length=2, max_length=300)
    clinical_notes: str | None = Field(default=None, max_length=3000)
    treatment_notes: str | None = Field(default=None, max_length=2000)

    @field_validator("symptoms")
    @classmethod
    def clean_symptoms(cls, items: list[str] | None) -> list[str] | None:
        return _clean_symptoms(items)


class RecordOut(BaseModel):
    id: str
    patient_id: str
    doctor_email: str
    appointment_id: str | None
    chief_complaint: str
    symptoms: list[str]
    diagnosis: str
    clinical_notes: str | None
    treatment_notes: str | None
    blood_pressure: str | None
    temperature_c: float | None
    pulse_bpm: int | None
    respiratory_rate: int | None
    oxygen_saturation: int | None
    height_cm: float | None
    weight_kg: float | None
    created_at: datetime