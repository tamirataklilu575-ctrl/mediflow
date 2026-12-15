import re
from datetime import date
from decimal import Decimal
from enum import Enum

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator

from app.core.audit import audit
from app.core.clinic_time import clinic_now
from app.core.money import to_birr, to_santim
from app.deps import require_roles
from app.models.expense import Expense
from app.models.user import Role, User

router = APIRouter(prefix="/expenses", tags=["expenses"])

ADMIN_ONLY = require_roles(Role.admin)


class Category(str, Enum):
    supplies = "supplies"
    salaries = "salaries"
    rent = "rent"
    utilities = "utilities"
    equipment = "equipment"
    other = "other"


class ExpenseIn(BaseModel):
    description: str = Field(min_length=2, max_length=150)
    category: Category
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    spent_on: date

    @field_validator("spent_on")
    @classmethod
    def not_in_future(cls, value: date) -> date:
        if value > clinic_now().date():
            raise ValueError("Date cannot be in the future")
        return value


class VoidIn(BaseModel):
    reason: str = Field(min_length=3, max_length=200)


class ExpenseOut(BaseModel):
    id: str
    description: str
    category: str
    amount: float
    spent_on: str
    recorded_by: str
    voided: bool
    void_reason: str | None


def to_out(e: Expense) -> ExpenseOut:
    return ExpenseOut(
        id=str(e.id),
        description=e.description,
        category=e.category,
        amount=to_birr(e.amount_santim),
        spent_on=e.spent_on,
        recorded_by=e.recorded_by,
        voided=e.voided,
        void_reason=e.void_reason,
    )


@router.post("", response_model=ExpenseOut, status_code=201)
async def add_expense(data: ExpenseIn, user: User = Depends(ADMIN_ONLY)):
    expense = Expense(
        description=data.description.strip(),
        category=data.category.value,
        amount_santim=to_santim(data.amount),
        spent_on=data.spent_on.isoformat(),
        recorded_by=user.email,
    )
    await expense.insert()
    await audit(user.email, "expense_recorded", "expense", str(expense.id))
    return to_out(expense)


@router.get("", response_model=list[ExpenseOut])
async def list_expenses(
    month: str | None = Query(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
    _admin: User = Depends(ADMIN_ONLY),
):
    """Expenses of one month (example: 2026-12). Default: the current month."""
    if month is None:
        now = clinic_now()
        month = f"{now.year:04d}-{now.month:02d}"
    year, mon = int(month[:4]), int(month[5:7])
    start = f"{year:04d}-{mon:02d}-01"
    nxt = f"{year + (mon == 12):04d}-{mon % 12 + 1:02d}-01"
    items = (
        await Expense.find(Expense.spent_on >= start, Expense.spent_on < nxt)
        .sort("-spent_on")
        .limit(500)
        .to_list()
    )
    return [to_out(e) for e in items]


@router.patch("/{expense_id}/void", response_model=ExpenseOut)
async def void_expense(
    expense_id: PydanticObjectId, data: VoidIn, user: User = Depends(ADMIN_ONLY)
):
    """An expense is never deleted. It is marked as void, with a reason."""
    expense = await Expense.get(expense_id)
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    if expense.voided:
        raise HTTPException(status_code=400, detail="Expense is already void")
    expense.voided = True
    expense.void_reason = data.reason.strip()
    expense.voided_by = user.email
    await expense.save()
    await audit(user.email, "expense_voided", "expense", str(expense.id))
    return to_out(expense)