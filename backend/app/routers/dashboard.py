from datetime import date, datetime, time, timedelta

from beanie.operators import In
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.clinic_time import clinic_now, local_to_utc
from app.core.money import to_birr
from app.deps import require_roles
from app.models.appointment import Appointment, AppointmentStatus
from app.models.patient import Patient
from app.models.user import Role, User
from app.models.waiting_entry import WaitingEntry, WaitingStatus
from app.routers.reports import money_in_range, outstanding_santim

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

ALL_STAFF = require_roles(Role.admin, Role.receptionist, Role.doctor)


class ScheduleItem(BaseModel):
    id: str
    start_time: datetime
    end_time: datetime
    patient_id: str
    patient_name: str | None
    doctor_email: str
    reason: str | None
    status: AppointmentStatus


class DayCount(BaseModel):
    day: date
    count: int


class DashboardOut(BaseModel):
    day: date
    role: Role
    appointments: dict[str, int]
    schedule: list[ScheduleItem]
    week: list[DayCount]
    # The fields below are filled only for the roles that may see them
    patients_registered_today: int | None = None
    waiting_count: int | None = None
    outstanding_balance: float | None = None
    net_revenue_today: float | None = None


@router.get("", response_model=DashboardOut)
async def dashboard(user: User = Depends(ALL_STAFF)):
    today = clinic_now().date()
    start = datetime.combine(today, time.min)  # clinic time
    end = start + timedelta(days=1)
    week_end = start + timedelta(days=7)

    conditions = [Appointment.start_time >= start, Appointment.start_time < week_end]
    if user.role == Role.doctor:
        conditions.append(Appointment.doctor_email == user.email)  # only their own
    upcoming = await Appointment.find(*conditions).sort("start_time").to_list()

    todays = [a for a in upcoming if a.start_time < end]
    counts = {s.value: 0 for s in AppointmentStatus}
    for a in todays:
        counts[a.status.value] += 1

    week_counts = {start.date() + timedelta(days=i): 0 for i in range(7)}
    for a in upcoming:
        if a.status in (AppointmentStatus.scheduled, AppointmentStatus.completed):
            week_counts[a.start_time.date()] += 1

    names: dict[str, str] = {}
    ids = list({a.patient_id for a in todays})
    if ids:
        patients = await Patient.find(In(Patient.patient_id, ids)).to_list()
        names = {p.patient_id: f"{p.first_name} {p.last_name}" for p in patients}

    extra: dict = {}
    if user.role in (Role.admin, Role.receptionist):
        extra["patients_registered_today"] = await Patient.find(
            Patient.created_at >= local_to_utc(start),
            Patient.created_at < local_to_utc(end),
        ).count()
        extra["waiting_count"] = await WaitingEntry.find(
            WaitingEntry.status == WaitingStatus.waiting
        ).count()
        extra["outstanding_balance"] = to_birr(await outstanding_santim())
    if user.role == Role.admin:
        money = await money_in_range(local_to_utc(start), local_to_utc(end))
        extra["net_revenue_today"] = to_birr(money["collected"] - money["refunded"])

    return DashboardOut(
        day=today,
        role=user.role,
        appointments=counts,
        schedule=[
            ScheduleItem(
                id=str(a.id),
                start_time=a.start_time,
                end_time=a.end_time,
                patient_id=a.patient_id,
                patient_name=names.get(a.patient_id),
                doctor_email=a.doctor_email,
                reason=a.reason,
                status=a.status,
            )
            for a in todays[:100]
        ],
        week=[DayCount(day=d, count=n) for d, n in week_counts.items()],
        **extra,
    )