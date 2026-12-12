from datetime import datetime, timezone

from beanie import Document
from pydantic import Field


class AuditLog(Document):
    user_email: str
    action: str
    target_type: str | None = None
    target_id: str | None = None
    detail: str | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "audit_logs"