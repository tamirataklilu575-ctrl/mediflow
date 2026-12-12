from app.models.audit_log import AuditLog


async def audit(
    user_email: str,
    action: str,
    target_type: str | None = None,
    target_id: str | None = None,
    detail: str | None = None,
) -> None:
    """Write one line to the audit log."""
    await AuditLog(
        user_email=user_email,
        action=action,
        target_type=target_type,
        target_id=target_id,
        detail=detail,
    ).insert()