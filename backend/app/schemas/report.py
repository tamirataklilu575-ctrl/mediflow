from datetime import date

from pydantic import BaseModel


class DailySummary(BaseModel):
    day: date
    patients_registered: int
    appointments: dict[str, int]
    invoices_created: int
    total_billed: float
    payments_received: float
    payments_by_method: dict[str, float]
    outstanding_balance: float