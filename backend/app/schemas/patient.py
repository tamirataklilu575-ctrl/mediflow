from datetime import date

from pydantic import BaseModel, Field, field_validator

from app.models.patient import Gender


class PatientCreate(BaseModel):
    first_name: str = Field(min_length=2, max_length=50)
    last_name: str = Field(min_length=2, max_length=50)
    gender: Gender
    date_of_birth: date
    phone: str = Field(min_length=7, max_length=20)
    address: str | None = Field(default=None, max_length=200)
    emergency_contact: str | None = Field(default=None, max_length=100)

    @field_validator("date_of_birth")
    @classmethod
    def not_in_future(cls, value: date) -> date:
        if value > date.today():
            raise ValueError("Date of birth cannot be in the future")
        return value


class PatientOut(BaseModel):
    patient_id: str
    first_name: str
    last_name: str
    gender: Gender
    date_of_birth: date
    phone: str
    address: str | None
    emergency_contact: str | None
