from datetime import datetime, timezone
from enum import Enum

from beanie import Document, Indexed
from pydantic import BaseModel, Field


class PrescriptionStatus(str, Enum):
    active = "active"
    cancelled = "cancelled"


class PrescriptionItem(BaseModel):
    medication_name: str
    dosage: str
    frequency: str
    duration_days: int
    instructions: str | None = None


class Prescription(Document):
    patient_id: Indexed(str)
    doctor_email: str
    record_id: str
    items: list[PrescriptionItem]
    status: PrescriptionStatus = PrescriptionStatus.active
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "prescriptions"