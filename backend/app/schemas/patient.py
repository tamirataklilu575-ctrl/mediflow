from datetime import date

from pydantic import BaseModel, Field, field_validator

from app.models.patient import Gender


def _not_in_future(value: date | None) -> date | None:
    if value is not None and value > date.today():
        raise ValueError("Date of birth cannot be in the future")
    return value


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
        return _not_in_future(value)


class PatientUpdate(BaseModel):
    """Every field is optional: only the fields that are sent get changed."""

    first_name: str | None = Field(default=None, min_length=2, max_length=50)
    last_name: str | None = Field(default=None, min_length=2, max_length=50)
    gender: Gender | None = None
    date_of_birth: date | None = None
    phone: str | None = Field(default=None, min_length=7, max_length=20)
    address: str | None = Field(default=None, max_length=200)
    emergency_contact: str | None = Field(default=None, max_length=100)

    @field_validator("date_of_birth")
    @classmethod
    def not_in_future(cls, value: date | None) -> date | None:
        return _not_in_future(value)


class PatientOut(BaseModel):
    patient_id: str
    first_name: str
    last_name: str
    gender: Gender
    date_of_birth: date
    phone: str
    address: str | None
    emergency_contact: str | None


class PatientCount(BaseModel):
    total: int