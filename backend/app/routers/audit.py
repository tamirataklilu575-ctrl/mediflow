from datetime import datetime

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.deps import require_roles
from app.models.audit_log import AuditLog
from app.models.user import Role, User

router = APIRouter(prefix="/audit", tags=["audit"])


class AuditOut(BaseModel):
    id: str
    user_email: str
    action: str
    target_type: str | None
    target_id: str | None
    detail: str | None
    created_at: datetime


@router.get("", response_model=list[AuditOut])
async def list_logs(
    user_email: str | None = Query(default=None),
    action: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    _admin: User = Depends(require_roles(Role.admin)),
):
    """Admin only. The log can be read, never changed or deleted."""
    conditions = []
    if user_email:
        conditions.append(AuditLog.user_email == user_email.lower())
    if action:
        conditions.append(AuditLog.action == action)

    items = (
        await AuditLog.find(*conditions)
        .sort("-created_at")
        .skip(skip)
        .limit(limit)
        .to_list()
    )
    return [
        AuditOut(
            id=str(i.id),
            user_email=i.user_email,
            action=i.action,
            target_type=i.target_type,
            target_id=i.target_id,
            detail=i.detail,
            created_at=i.created_at,
        )
        for i in items
    ]