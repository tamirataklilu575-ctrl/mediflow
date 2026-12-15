from decimal import ROUND_HALF_UP, Decimal


def to_santim(amount: Decimal | int | float | str) -> int:
    """Birr to whole santim (1 birr = 100 santim). No floating point errors."""
    return int((Decimal(str(amount)) * 100).to_integral_value(rounding=ROUND_HALF_UP))


def to_birr(santim: int) -> float:
    return round(santim / 100, 2)