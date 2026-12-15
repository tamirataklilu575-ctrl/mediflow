from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pymongo import ReturnDocument

from app.core import database
from app.core.audit import audit
from app.core.config import settings
from app.core.money import to_birr, to_santim
from app.deps import require_roles
from app.models.invoice import Invoice, InvoiceItem, InvoiceStatus, PaymentMethod
from app.models.patient import Patient
from app.models.user import Role, User
from app.schemas.invoice import (
    InvoiceCreate,
    InvoiceOut,
    ItemOut,
    PaymentCreate,
    PaymentOut,
    RefundCreate,
)

router = APIRouter(prefix="/billing", tags=["billing"])

CAN_BILL = require_roles(Role.admin, Role.receptionist)
ADMIN_ONLY = require_roles(Role.admin)


def to_out(inv: Invoice) -> InvoiceOut:
    refunded = sum(p.amount_santim for p in inv.payments if p.kind == "refund")
    return InvoiceOut(
        id=str(inv.id),
        invoice_number=inv.invoice_number,
        patient_id=inv.patient_id,
        items=[
            ItemOut(
                description=i.description,
                quantity=i.quantity,
                unit_price=to_birr(i.unit_price_santim),
            )
            for i in inv.items
        ],
        total=to_birr(inv.total_santim),
        paid_amount=to_birr(inv.paid_santim),
        refunded_amount=to_birr(refunded),
        balance=to_birr(inv.total_santim - inv.paid_santim),
        status=inv.status,
        payments=[
            PaymentOut(
                amount=to_birr(p.amount_santim),
                method=p.method,
                received_by=p.received_by,
                paid_at=p.paid_at,
                kind=p.kind,
                reason=p.reason,
            )
            for p in inv.payments
        ],
        created_at=inv.created_at,
    )


def invoices_collection():
    return database.client[settings.mongodb_db_name]["invoices"]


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


async def apply_line(
    invoice: Invoice,
    amount_santim: int,
    method: PaymentMethod,
    user: User,
    kind: str,
    reason: str | None = None,
) -> bool:
    """Adds a payment or a refund in ONE database step.

    The checks live inside the update itself, so two requests at the same time
    can never push the invoice past its total or below zero.
    """
    entry = {
        "amount_santim": amount_santim,
        "method": method.value,
        "received_by": user.email,
        "paid_at": datetime.now(timezone.utc),
        "kind": kind,
        "reason": reason,
    }
    if kind == "payment":
        sign = 1
        guard = {
            "status": {"$in": ["unpaid", "partial"]},
            "$expr": {"$lte": [{"$add": ["$paid_santim", amount_santim]}, "$total_santim"]},
        }
    else:
        sign = -1
        guard = {
            "status": {"$in": ["partial", "paid"]},
            "paid_santim": {"$gte": amount_santim},
        }

    updated = await invoices_collection().find_one_and_update(
        {"_id": invoice.id, **guard},
        [
            {
                "$set": {
                    "paid_santim": {"$add": ["$paid_santim", sign * amount_santim]},
                    "payments": {"$concatArrays": ["$payments", [entry]]},
                }
            },
            {
                "$set": {
                    "status": {
                        "$cond": [
                            {"$gte": ["$paid_santim", "$total_santim"]},
                            "paid",
                            {"$cond": [{"$gt": ["$paid_santim", 0]}, "partial", "unpaid"]},
                        ]
                    }
                }
            },
        ],
        return_document=ReturnDocument.AFTER,
    )
    return updated is not None


@router.post("/invoices", response_model=InvoiceOut, status_code=201)
async def create_invoice(data: InvoiceCreate, user: User = Depends(CAN_BILL)):
    patient = await Patient.find_one(Patient.patient_id == data.patient_id.upper())
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    items = [
        InvoiceItem(
            description=i.description.strip(),
            quantity=i.quantity,
            unit_price_santim=to_santim(i.unit_price),
        )
        for i in data.items
    ]
    total = sum(i.quantity * i.unit_price_santim for i in items)  # the server calculates

    invoice = Invoice(
        invoice_number=await next_invoice_number(),
        patient_id=patient.patient_id,
        items=items,
        total_santim=total,
        created_by=user.email,
    )
    await invoice.insert()
    await audit(user.email, "invoice_created", "invoice", invoice.invoice_number, patient.patient_id)
    return to_out(invoice)


@router.get("/invoices", response_model=list[InvoiceOut])
async def list_invoices(
    status: InvoiceStatus | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    _user: User = Depends(CAN_BILL),
):
    """Newest first. Use status=unpaid or status=partial to see who still owes money."""
    conditions = [Invoice.status == status] if status else []
    invoices = (
        await Invoice.find(*conditions).sort("-created_at").skip(skip).limit(limit).to_list()
    )
    return [to_out(i) for i in invoices]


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
    amount = to_santim(data.amount)

    if not await apply_line(invoice, amount, data.method, user, "payment"):
        fresh = await get_invoice_or_404(invoice_number)
        if fresh.status in (InvoiceStatus.paid, InvoiceStatus.cancelled):
            raise HTTPException(status_code=400, detail=f"Invoice is already {fresh.status.value}")
        balance = to_birr(fresh.total_santim - fresh.paid_santim)
        raise HTTPException(
            status_code=400, detail=f"Payment is more than the balance ({balance})"
        )

    await audit(user.email, "payment_recorded", "invoice", invoice.invoice_number, invoice.patient_id)
    return to_out(await get_invoice_or_404(invoice_number))


@router.post("/invoices/{invoice_number}/refunds", response_model=InvoiceOut)
async def add_refund(
    invoice_number: str, data: RefundCreate, user: User = Depends(ADMIN_ONLY)
):
    """Admin only. A refund never deletes a payment; it is added as a new line."""
    invoice = await get_invoice_or_404(invoice_number)
    amount = to_santim(data.amount)

    if not await apply_line(invoice, amount, data.method, user, "refund", data.reason.strip()):
        fresh = await get_invoice_or_404(invoice_number)
        if fresh.status in (InvoiceStatus.unpaid, InvoiceStatus.cancelled):
            raise HTTPException(status_code=400, detail="Nothing has been paid on this invoice")
        paid = to_birr(fresh.paid_santim)
        raise HTTPException(
            status_code=400, detail=f"Refund is more than the amount paid ({paid})"
        )

    await audit(user.email, "refund_recorded", "invoice", invoice.invoice_number, invoice.patient_id)
    return to_out(await get_invoice_or_404(invoice_number))


@router.patch("/invoices/{invoice_number}/cancel", response_model=InvoiceOut)
async def cancel_invoice(invoice_number: str, user: User = Depends(ADMIN_ONLY)):
    invoice = await get_invoice_or_404(invoice_number)
    updated = await invoices_collection().find_one_and_update(
        {"_id": invoice.id, "status": "unpaid", "payments.0": {"$exists": False}},
        {"$set": {"status": "cancelled"}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(
            status_code=400,
            detail="Only an invoice with no payments can be cancelled. Use a refund instead.",
        )
    await audit(user.email, "invoice_cancelled", "invoice", invoice.invoice_number, invoice.patient_id)
    return to_out(await get_invoice_or_404(invoice_number))