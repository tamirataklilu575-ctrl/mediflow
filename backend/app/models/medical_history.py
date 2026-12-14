from datetime import datetime, timezone

from beanie import Document, Indexed
from pydantic import Field


class MedicalHistory(Document):
    patient_id: Indexed(str, unique=True)
    blood_group: str | None = None
    allergies: list[str] = []
    chronic_conditions: list[str] = []
    past_surgeries: list[str] = []
    family_history: str | None = None
    notes: str | None = None
    updated_by: str
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "medical_histories"