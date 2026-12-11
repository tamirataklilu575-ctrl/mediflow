from datetime import date, datetime, timezone
from enum import Enum

from beanie import Document, Indexed
from pydantic import Field


class Gender(str, Enum):
    male = "male"
    female = "female"


class Patient(Document):
    patient_id: Indexed(str, unique=True)  # example: MF-000001
    first_name: str
    last_name: str
    gender: Gender
    date_of_birth: date
    phone: str
    address: str | None = None
    emergency_contact: str | None = None
    is_active: bool = True
    created_by: str  # email of the staff who registered the patient
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "patients"
