from datetime import datetime, timezone
from enum import Enum

from beanie import Document
from pydantic import Field


class AppointmentStatus(str, Enum):
    scheduled = "scheduled"
    completed = "completed"
    cancelled = "cancelled"
    no_show = "no_show"


class Appointment(Document):
    patient_id: str
    doctor_email: str
    start_time: datetime
    end_time: datetime
    reason: str | None = None
    status: AppointmentStatus = AppointmentStatus.scheduled
    created_by: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "appointments"