from datetime import datetime

from beanie import PydanticObjectId
from pydantic import BaseModel, Field

from app.models.prescription import PrescriptionStatus


class ItemIn(BaseModel):
    medication_name: str = Field(min_length=2, max_length=100)
    dosage: str = Field(min_length=1, max_length=50)  # example: 500mg
    frequency: str = Field(min_length=1, max_length=50)  # example: 3 times a day
    duration_days: int = Field(ge=1, le=365)
    instructions: str | None = Field(default=None, max_length=200)


class PrescriptionCreate(BaseModel):
    patient_id: str
    record_id: PydanticObjectId
    items: list[ItemIn] = Field(min_length=1, max_length=20)


class PrescriptionOut(BaseModel):
    id: str
    patient_id: str
    doctor_email: str
    record_id: str
    items: list[ItemIn]
    status: PrescriptionStatus
    created_at: datetime