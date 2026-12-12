from datetime import datetime

from pydantic import BaseModel, Field

from app.models.invoice import InvoiceStatus, PaymentMethod


class ItemIn(BaseModel):
    description: str = Field(min_length=2, max_length=100)
    quantity: int = Field(ge=1, le=1000)
    unit_price: float = Field(gt=0, le=10_000_000)


class InvoiceCreate(BaseModel):
    patient_id: str
    items: list[ItemIn] = Field(min_length=1, max_length=50)


class PaymentCreate(BaseModel):
    amount: float = Field(gt=0, le=10_000_000)
    method: PaymentMethod


class PaymentOut(BaseModel):
    amount: float
    method: PaymentMethod
    received_by: str
    paid_at: datetime


class InvoiceOut(BaseModel):
    id: str
    invoice_number: str
    patient_id: str
    items: list[ItemIn]
    total: float
    paid_amount: float
    balance: float
    status: InvoiceStatus
    payments: list[PaymentOut]
    created_at: datetime