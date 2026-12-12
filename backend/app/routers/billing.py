from fastapi import APIRouter, Depends, HTTPException
from pymongo import ReturnDocument

from app.core import database
from app.core.config import settings
from app.deps import require_roles
from app.models.invoice import Invoice, InvoiceItem, InvoiceStatus, Payment
from app.models.patient import Patient
from app.models.user import Role, User
from app.schemas.invoice import (
    InvoiceCreate,
    InvoiceOut,
    ItemIn,
    PaymentCreate,
    PaymentOut,
)

router = APIRouter(prefix="/billing", tags=["billing"])

CAN_BILL = require_roles(Role.admin, Role.receptionist)
ADMIN_ONLY = require_roles(Role.admin)


def to_out(inv: Invoice) -> InvoiceOut:
    return InvoiceOut(
        id=str(inv.id),
        invoice_number=inv.invoice_number,
        patient_id=inv.patient_id,
        items=[ItemIn(**i.model_dump()) for i in inv.items],
        total=inv.total,
        paid_amount=inv.paid_amount,
        balance=round(inv.total - inv.paid_amount, 2),
        status=inv.status,
        payments=[PaymentOut(**p.model_dump()) for p in inv.payments],
        created_at=inv.created_at,
    )


async def next_invoice_number() -> str:
    counters = database.client[settings.mongodb_db_name]["counters"]
    doc = await counters.find_one_and_update(
        {"_id": "invoice"},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return f"INV-{doc['seq']:06d}"


async def get_invoice_or_404(invoice_number: str) -> Invoice:
    invoice = await Invoice.find_one(Invoice.invoice_number == invoice_number.upper())
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return invoice


@router.post("/invoices", response_model=InvoiceOut, status_code=201)
async def create_invoice(data: InvoiceCreate, user: User = Depends(CAN_BILL)):
    patient = await Patient.find_one(Patient.patient_id == data.patient_id.upper())
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    items = [InvoiceItem(**i.model_dump()) for i in data.items]
    total = round(sum(i.quantity * i.unit_price for i in items), 2)  # server calculates

    invoice = Invoice(
        invoice_number=await next_invoice_number(),
        patient_id=patient.patient_id,
        items=items,
        total=total,
        created_by=user.email,
    )
    await invoice.insert()
    return to_out(invoice)


@router.get("/invoices/patient/{patient_id}", response_model=list[InvoiceOut])
async def patient_invoices(patient_id: str, _user: User = Depends(CAN_BILL)):
    invoices = (
        await Invoice.find(Invoice.patient_id == patient_id.upper())
        .sort("-created_at")
        .to_list()
    )
    return [to_out(i) for i in invoices]


@router.get("/invoices/{invoice_number}", response_model=InvoiceOut)
async def get_invoice(invoice_number: str, _user: User = Depends(CAN_BILL)):
    return to_out(await get_invoice_or_404(invoice_number))


@router.post("/invoices/{invoice_number}/payments", response_model=InvoiceOut)
async def add_payment(
    invoice_number: str, data: PaymentCreate, user: User = Depends(CAN_BILL)
):
    invoice = await get_invoice_or_404(invoice_number)

    if invoice.status in (InvoiceStatus.paid, InvoiceStatus.cancelled):
        raise HTTPException(status_code=400, detail=f"Invoice is already {invoice.status.value}")

    balance = round(invoice.total - invoice.paid_amount, 2)
    if data.amount > balance:
        raise HTTPException(
            status_code=400, detail=f"Payment is more than the balance ({balance})"
        )

    invoice.payments.append(
        Payment(amount=data.amount, method=data.method, received_by=user.email)
    )
    invoice.paid_amount = round(invoice.paid_amount + data.amount, 2)
    invoice.status = (
        InvoiceStatus.paid
        if invoice.paid_amount >= invoice.total
        else InvoiceStatus.partial
    )
    await invoice.save()
    return to_out(invoice)


@router.patch("/invoices/{invoice_number}/cancel", response_model=InvoiceOut)
async def cancel_invoice(invoice_number: str, _admin: User = Depends(ADMIN_ONLY)):
    invoice = await get_invoice_or_404(invoice_number)
    if invoice.paid_amount > 0:
        raise HTTPException(status_code=400, detail="Cannot cancel an invoice that has payments")
    if invoice.status == InvoiceStatus.cancelled:
        raise HTTPException(status_code=400, detail="Invoice is already cancelled")

    invoice.status = InvoiceStatus.cancelled
    await invoice.save()
    return to_out(invoice)