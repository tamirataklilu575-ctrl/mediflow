from datetime import datetime, timedelta, timezone

# Ethiopia is UTC+3 all year (no daylight saving time)
CLINIC_OFFSET = timedelta(hours=3)
CLINIC_TZ = timezone(CLINIC_OFFSET)


def clinic_now() -> datetime:
    """The current time in the clinic (Ethiopia), without a timezone tag."""
    return datetime.now(CLINIC_TZ).replace(tzinfo=None)


def local_to_utc(value: datetime) -> datetime:
    """Clinic time (no tag) to UTC (no tag). The database keeps UTC."""
    return value - CLINIC_OFFSET


def utc_to_local(value: datetime) -> datetime:
    """UTC (any tag) to clinic time (no tag)."""
    return value.replace(tzinfo=None) + CLINIC_OFFSET