from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.models.invoice import InvoiceStatus, PaymentMethod


class ItemIn(BaseModel):
    description: str = Field(min_length=2, max_length=100)
    quantity: int = Field(ge=1, le=1000)
    unit_price: Decimal = Field(gt=0, max_digits=12, decimal_places=2)


class ItemOut(BaseModel):
    description: str
    quantity: int
    unit_price: float


class InvoiceCreate(BaseModel):
    patient_id: str
    items: list[ItemIn] = Field(min_length=1, max_length=50)


class PaymentCreate(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    method: PaymentMethod


class RefundCreate(PaymentCreate):
    reason: str = Field(min_length=3, max_length=200)


class PaymentOut(BaseModel):
    amount: float
    method: PaymentMethod
    received_by: str
    paid_at: datetime
    kind: Literal["payment", "refund"]
    reason: str | None


class InvoiceOut(BaseModel):
    id: str
    invoice_number: str
    patient_id: str
    items: list[ItemOut]
    total: float
    paid_amount: float  # payments minus refunds
    refunded_amount: float
    balance: float
    status: InvoiceStatus
    payments: list[PaymentOut]
    created_at: datetime