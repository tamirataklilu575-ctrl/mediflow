from datetime import date

from pydantic import BaseModel


class DailySummary(BaseModel):
    day: date
    patients_registered: int
    appointments: dict[str, int]
    invoices_created: int
    total_billed: float
    payments_received: float  # money in (before refunds)
    refunds_total: float
    net_revenue: float
    expenses_total: float
    payments_by_method: dict[str, float]  # net of refunds
    outstanding_balance: float


class DayPoint(BaseModel):
    day: date
    collected: float
    refunded: float
    expenses: float


class MonthlySummary(BaseModel):
    month: str
    invoices_created: int
    total_billed: float
    collected: float
    refunded: float
    net_revenue: float
    expenses_total: float
    profit: float
    payments_by_method: dict[str, float]
    expenses_by_category: dict[str, float]
    outstanding_balance: float
    daily: list[DayPoint]