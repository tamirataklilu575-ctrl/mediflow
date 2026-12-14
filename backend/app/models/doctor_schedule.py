from datetime import datetime, timezone

from beanie import Document, Indexed
from pydantic import BaseModel, Field


class WorkingBlock(BaseModel):
    weekday: int  # 0 = Monday ... 6 = Sunday
    start: str  # example: "09:00"
    end: str  # example: "12:00"


class DoctorSchedule(Document):
    doctor_email: Indexed(str, unique=True)
    slot_minutes: int = 30
    blocks: list[WorkingBlock] = []
    updated_by: str
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "doctor_schedules"