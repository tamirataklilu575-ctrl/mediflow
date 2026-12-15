from datetime import datetime, timezone

from beanie import Document, Indexed
from pydantic import Field


class MedicalRecord(Document):
    patient_id: Indexed(str)
    doctor_email: str
    appointment_id: str | None = None
    chief_complaint: str
    symptoms: list[str] = []
    diagnosis: str
    clinical_notes: str | None = None
    treatment_notes: str | None = None
    blood_pressure: str | None = None
    temperature_c: float | None = None
    pulse_bpm: int | None = None
    respiratory_rate: int | None = None
    oxygen_saturation: int | None = None
    height_cm: float | None = None
    weight_kg: float | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "medical_records"