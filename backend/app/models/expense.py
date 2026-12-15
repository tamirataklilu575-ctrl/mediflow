from datetime import datetime, timezone

from beanie import Document
from pydantic import Field


class Expense(Document):
    description: str
    category: str
    amount_santim: int
    spent_on: str  # "YYYY-MM-DD" in clinic time
    recorded_by: str
    voided: bool = False
    void_reason: str | None = None
    voided_by: str | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "expenses"