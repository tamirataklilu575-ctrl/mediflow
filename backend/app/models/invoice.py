from datetime import datetime, timezone
from enum import Enum

from beanie import Document, Indexed
from pydantic import BaseModel, Field


class InvoiceStatus(str, Enum):
    unpaid = "unpaid"
    partial = "partial"
    paid = "paid"
    cancelled = "cancelled"


class PaymentMethod(str, Enum):
    cash = "cash"
    mobile_money = "mobile_money"
    card = "card"
    bank_transfer = "bank_transfer"


class InvoiceItem(BaseModel):
    description: str
    quantity: int
    unit_price: float


class Payment(BaseModel):
    amount: float
    method: PaymentMethod
    received_by: str
    paid_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class Invoice(Document):
    invoice_number: Indexed(str, unique=True)  # example: INV-000001
    patient_id: Indexed(str)
    items: list[InvoiceItem]
    total: float
    paid_amount: float = 0.0
    status: InvoiceStatus = InvoiceStatus.unpaid
    payments: list[Payment] = []
    created_by: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "invoices"