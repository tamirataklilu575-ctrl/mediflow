from datetime import datetime, timedelta, timezone

# Ethiopia is UTC+3 all year (no daylight saving time)
CLINIC_TZ = timezone(timedelta(hours=3))


def clinic_now() -> datetime:
    """The current time in the clinic (Ethiopia), without a timezone tag."""
    return datetime.now(CLINIC_TZ).replace(tzinfo=None)