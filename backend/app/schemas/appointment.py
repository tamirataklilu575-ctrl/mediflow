from datetime import datetime

from pydantic import BaseModel, EmailStr, Field

from app.models.appointment import AppointmentStatus


class AppointmentCreate(BaseModel):
    patient_id: str
    doctor_email: EmailStr
    start_time: datetime
    duration_minutes: int = Field(default=30, ge=5, le=240)
    reason: str | None = Field(default=None, max_length=200)


class RescheduleIn(BaseModel):
    start_time: datetime
    duration_minutes: int | None = Field(default=None, ge=5, le=240)


class StatusUpdate(BaseModel):
    status: AppointmentStatus


class AppointmentOut(BaseModel):
    id: str
    patient_id: str
    doctor_email: str
    start_time: datetime
    end_time: datetime
    reason: str | None
    status: AppointmentStatus