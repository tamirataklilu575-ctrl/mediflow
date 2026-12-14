from datetime import date, datetime, timezone
from enum import Enum

from beanie import Document, Indexed
from pydantic import Field


class WaitingStatus(str, Enum):
    waiting = "waiting"
    booked = "booked"
    cancelled = "cancelled"


class WaitingEntry(Document):
    patient_id: Indexed(str)
    doctor_email: str | None = None
    preferred_date: date | None = None
    note: str | None = None
    status: WaitingStatus = WaitingStatus.waiting
    created_by: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "waiting_list"