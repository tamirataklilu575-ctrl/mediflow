from decimal import ROUND_HALF_UP, Decimal

from pymongo import MongoClient

from app.core.config import settings


def to_santim(value) -> int:
    return int((Decimal(str(value)) * 100).to_integral_value(rounding=ROUND_HALF_UP))


print(f"Database that will be changed: {settings.mongodb_db_name}")
if input("Continue? (y/n): ").strip().lower() != "y":
    raise SystemExit("Stopped. Nothing was changed.")

client = MongoClient(settings.mongodb_url)
invoices = client[settings.mongodb_db_name]["invoices"]

changed = 0
for doc in invoices.find({"total_santim": {"$exists": False}}):
    items = [
        {
            "description": i["description"],
            "quantity": i["quantity"],
            "unit_price_santim": to_santim(i["unit_price"]),
        }
        for i in doc.get("items", [])
    ]
    payments = [
        {
            "amount_santim": to_santim(p["amount"]),
            "method": p["method"],
            "received_by": p["received_by"],
            "paid_at": p["paid_at"],
            "kind": "payment",
            "reason": None,
        }
        for p in doc.get("payments", [])
    ]
    total = sum(i["quantity"] * i["unit_price_santim"] for i in items)
    paid = sum(p["amount_santim"] for p in payments)

    status = doc.get("status", "unpaid")
    if status != "cancelled":
        status = "paid" if paid >= total else "partial" if paid > 0 else "unpaid"

    invoices.update_one(
        {"_id": doc["_id"]},
        {
            "$set": {
                "items": items,
                "payments": payments,
                "total_santim": total,
                "paid_santim": paid,
                "status": status,
            },
            "$unset": {"total": "", "paid_amount": ""},
        },
    )
    changed += 1

client.close()
print(f"Done. Invoices converted: {changed}")