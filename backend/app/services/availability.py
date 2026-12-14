from datetime import date, datetime, time, timedelta

from app.core.clinic_time import clinic_now
from app.models.appointment import Appointment, AppointmentStatus
from app.models.doctor_schedule import DoctorSchedule


def _to_time(text: str) -> time:
    return datetime.strptime(text, "%H:%M").time()


async def get_schedule(doctor_email: str) -> DoctorSchedule | None:
    return await DoctorSchedule.find_one(DoctorSchedule.doctor_email == doctor_email)


def fits_schedule(schedule: DoctorSchedule, start: datetime, end: datetime) -> bool:
    """True when the whole appointment is inside one working block of that day."""
    if start.date() != end.date():
        return False
    for block in schedule.blocks:
        if (
            block.weekday == start.weekday()
            and _to_time(block.start) <= start.time()
            and end.time() <= _to_time(block.end)
        ):
            return True
    return False


async def free_slots(schedule: DoctorSchedule, day: date) -> list[tuple[datetime, datetime]]:
    """Free time slots of one doctor on one day (past slots and booked slots are left out)."""
    day_start = datetime.combine(day, time.min)
    day_end = day_start + timedelta(days=1)

    booked = await Appointment.find(
        Appointment.doctor_email == schedule.doctor_email,
        Appointment.status == AppointmentStatus.scheduled,
        Appointment.start_time < day_end,
        Appointment.end_time > day_start,
    ).to_list()
    busy = [(a.start_time, a.end_time) for a in booked]

    now = clinic_now()
    step = timedelta(minutes=schedule.slot_minutes)
    slots: list[tuple[datetime, datetime]] = []

    for block in sorted(schedule.blocks, key=lambda b: b.start):
        if block.weekday != day.weekday():
            continue
        cursor = datetime.combine(day, _to_time(block.start))
        block_end = datetime.combine(day, _to_time(block.end))
        while cursor + step <= block_end:
            slot_end = cursor + step
            taken = any(s < slot_end and e > cursor for s, e in busy)
            if cursor > now and not taken:
                slots.append((cursor, slot_end))
            cursor = slot_end
    return slots