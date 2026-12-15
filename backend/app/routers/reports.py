from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, Query

from app.core.clinic_time import clinic_now, local_to_utc, utc_to_local
from app.core.money import to_birr
from app.deps import require_roles
from app.models.appointment import Appointment, AppointmentStatus
from app.models.expense import Expense
from app.models.invoice import Invoice, InvoiceStatus
from app.models.patient import Patient
from app.models.user import Role, User
from app.schemas.report import DailySummary, DayPoint, MonthlySummary

router = APIRouter(prefix="/reports", tags=["reports"])

ADMIN_ONLY = require_roles(Role.admin)


async def money_in_range(start_utc: datetime, end_utc: datetime) -> dict:
    """Payments and refunds recorded between two UTC moments, in whole santim."""
    collected = 0
    refunded = 0
    by_method: dict[str, int] = {}
    per_day: dict[date, dict[str, int]] = {}

    invoices = await Invoice.find(
        {"payments.paid_at": {"$gte": start_utc, "$lt": end_utc}}
    ).to_list()
    for invoice in invoices:
        for p in invoice.payments:
            paid = p.paid_at.replace(tzinfo=None)
            if not (start_utc <= paid < end_utc):
                continue
            slot = per_day.setdefault(utc_to_local(paid).date(), {"collected": 0, "refunded": 0})
            method = p.method.value
            if p.kind == "refund":
                refunded += p.amount_santim
                slot["refunded"] += p.amount_santim
                by_method[method] = by_method.get(method, 0) - p.amount_santim
            else:
                collected += p.amount_santim
                slot["collected"] += p.amount_santim
                by_method[method] = by_method.get(method, 0) + p.amount_santim

    return {"collected": collected, "refunded": refunded, "by_method": by_method, "per_day": per_day}


async def outstanding_santim() -> int:
    open_invoices = await Invoice.find(
        Invoice.status != InvoiceStatus.cancelled,
        Invoice.status != InvoiceStatus.paid,
    ).to_list()
    return sum(i.total_santim - i.paid_santim for i in open_invoices)


@router.get("/daily", response_model=DailySummary)
async def daily_summary(
    day: date | None = Query(default=None, description="Example: 2026-12-12 (default: today)"),
    _admin: User = Depends(ADMIN_ONLY),
):
    day = day or clinic_now().date()
    start = datetime.combine(day, time.min)  # clinic time
    end = start + timedelta(days=1)
    start_utc, end_utc = local_to_utc(start), local_to_utc(end)

    patients = await Patient.find(
        Patient.created_at >= start_utc, Patient.created_at < end_utc
    ).count()

    appointments: dict[str, int] = {}
    for status in AppointmentStatus:
        appointments[status.value] = await Appointment.find(
            Appointment.start_time >= start,
            Appointment.start_time < end,
            Appointment.status == status,
        ).count()

    created = await Invoice.find(
        Invoice.created_at >= start_utc,
        Invoice.created_at < end_utc,
        Invoice.status != InvoiceStatus.cancelled,
    ).to_list()
    billed = sum(i.total_santim for i in created)

    money = await money_in_range(start_utc, end_utc)

    expenses = await Expense.find(
        Expense.spent_on == day.isoformat(), Expense.voided == False  # noqa: E712
    ).to_list()
    expenses_total = sum(e.amount_santim for e in expenses)

    return DailySummary(
        day=day,
        patients_registered=patients,
        appointments=appointments,
        invoices_created=len(created),
        total_billed=to_birr(billed),
        payments_received=to_birr(money["collected"]),
        refunds_total=to_birr(money["refunded"]),
        net_revenue=to_birr(money["collected"] - money["refunded"]),
        expenses_total=to_birr(expenses_total),
        payments_by_method={m: to_birr(v) for m, v in money["by_method"].items()},
        outstanding_balance=to_birr(await outstanding_santim()),
    )


@router.get("/monthly", response_model=MonthlySummary)
async def monthly_summary(
    month: str | None = Query(
        default=None,
        pattern=r"^\d{4}-(0[1-9]|1[0-2])$",
        description="Example: 2026-12 (default: this month)",
    ),
    _admin: User = Depends(ADMIN_ONLY),
):
    if month is None:
        now = clinic_now()
        year, mon = now.year, now.month
    else:
        year, mon = int(month[:4]), int(month[5:7])
    month_text = f"{year:04d}-{mon:02d}"

    start = datetime(year, mon, 1)  # clinic time
    end = datetime(year + (mon == 12), mon % 12 + 1, 1)
    start_utc, end_utc = local_to_utc(start), local_to_utc(end)

    created = await Invoice.find(
        Invoice.created_at >= start_utc,
        Invoice.created_at < end_utc,
        Invoice.status != InvoiceStatus.cancelled,
    ).to_list()
    billed = sum(i.total_santim for i in created)

    money = await money_in_range(start_utc, end_utc)

    expenses = await Expense.find(
        Expense.spent_on >= start.date().isoformat(),
        Expense.spent_on < end.date().isoformat(),
        Expense.voided == False,  # noqa: E712
    ).to_list()
    expenses_total = sum(e.amount_santim for e in expenses)
    by_category: dict[str, int] = {}
    expenses_per_day: dict[date, int] = {}
    for e in expenses:
        by_category[e.category] = by_category.get(e.category, 0) + e.amount_santim
        spent = date.fromisoformat(e.spent_on)
        expenses_per_day[spent] = expenses_per_day.get(spent, 0) + e.amount_santim

    daily: list[DayPoint] = []
    cursor = start.date()
    while cursor < end.date():
        slot = money["per_day"].get(cursor, {"collected": 0, "refunded": 0})
        daily.append(
            DayPoint(
                day=cursor,
                collected=to_birr(slot["collected"]),
                refunded=to_birr(slot["refunded"]),
                expenses=to_birr(expenses_per_day.get(cursor, 0)),
            )
        )
        cursor += timedelta(days=1)

    net = money["collected"] - money["refunded"]
    return MonthlySummary(
        month=month_text,
        invoices_created=len(created),
        total_billed=to_birr(billed),
        collected=to_birr(money["collected"]),
        refunded=to_birr(money["refunded"]),
        net_revenue=to_birr(net),
        expenses_total=to_birr(expenses_total),
        profit=to_birr(net - expenses_total),
        payments_by_method={m: to_birr(v) for m, v in money["by_method"].items()},
        expenses_by_category={c: to_birr(v) for c, v in by_category.items()},
        outstanding_balance=to_birr(await outstanding_santim()),
        daily=daily,
    )