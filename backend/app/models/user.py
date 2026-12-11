from datetime import datetime, timezone
from enum import Enum

from beanie import Document, Indexed
from pydantic import Field


class Role(str, Enum):
    admin = "admin"
    doctor = "doctor"
    receptionist = "receptionist"


class User(Document):
    email: Indexed(str, unique=True)
    full_name: str
    hashed_password: str
    role: Role
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "users"
