from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, Query

from app.deps import require_roles
from app.models.appointment import Appointment, AppointmentStatus
from app.models.invoice import Invoice, InvoiceStatus
from app.models.patient import Patient
from app.models.user import Role, User
from app.schemas.report import DailySummary

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/daily", response_model=DailySummary)
async def daily_summary(
    day: date | None = Query(default=None, description="Example: 2026-12-12 (default: today)"),
    _admin: User = Depends(require_roles(Role.admin)),
):
    day = day or date.today()
    start = datetime.combine(day, time.min)
    end = start + timedelta(days=1)

    # 1. New patients registered that day
    patients = await Patient.find(
        Patient.created_at >= start, Patient.created_at < end
    ).count()

    # 2. Appointments of that day, counted by status
    appointments = {}
    for status in AppointmentStatus:
        appointments[status.value] = await Appointment.find(
            Appointment.start_time >= start,
            Appointment.start_time < end,
            Appointment.status == status,
        ).count()

    # 3. Invoices created that day (cancelled ones are not counted)
    created = await Invoice.find(
        Invoice.created_at >= start,
        Invoice.created_at < end,
        Invoice.status != InvoiceStatus.cancelled,
    ).to_list()
    total_billed = round(sum(i.total for i in created), 2)

    # 4. Money received that day
    received = 0.0
    by_method: dict[str, float] = {}
    with_payments = await Invoice.find(Invoice.paid_amount > 0).to_list()
    for invoice in with_payments:
        for p in invoice.payments:
            paid_at = p.paid_at.replace(tzinfo=None)
            if start <= paid_at < end:
                received += p.amount
                by_method[p.method.value] = round(by_method.get(p.method.value, 0) + p.amount, 2)

    # 5. Money still owed (all time)
    open_invoices = await Invoice.find(
        Invoice.status != InvoiceStatus.cancelled,
        Invoice.status != InvoiceStatus.paid,
    ).to_list()
    outstanding = round(sum(i.total - i.paid_amount for i in open_invoices), 2)

    return DailySummary(
        day=day,
        patients_registered=patients,
        appointments=appointments,
        invoices_created=len(created),
        total_billed=total_billed,
        payments_received=round(received, 2),
        payments_by_method=by_method,
        outstanding_balance=outstanding,
    )