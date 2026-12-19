from datetime import datetime, timedelta

import pytest

from tests.conftest import DOCTOR_EMAIL, create_staff
from app.core.clinic_time import clinic_now
def future(days, hour, minute=0):
    d = datetime.now() + timedelta(days=days)
    return d.replace(hour=hour, minute=minute, second=0, microsecond=0).isoformat()


# ---------- Login and setup ----------

def test_no_token_means_no_access(client):
    assert client.get("/patients").status_code == 401


def test_wrong_password_is_rejected(client, admin):
    res = client.post(
        "/auth/login", data={"username": "admin@test.com", "password": "wrong-password"}
    )
    assert res.status_code == 401


def test_setup_works_only_once(client, admin):
    res = client.post(
        "/auth/setup",
        json={"email": "evil@test.com", "full_name": "Evil Admin", "password": "EvilPass123"},
    )
    assert res.status_code == 403


# ---------- Patients ----------

def test_receptionist_registers_and_doctor_cannot(client, receptionist, doctor):
    body = {
        "first_name": "Almaz",
        "last_name": "Tesfaye",
        "gender": "female",
        "date_of_birth": "1985-03-01",
        "phone": "0922334455",
    }
    assert client.post("/patients", headers=receptionist, json=body).status_code == 201
    assert client.post("/patients", headers=doctor, json=body).status_code == 403


def test_patient_ids_are_unique(client, receptionist):
    body = {
        "first_name": "Test",
        "last_name": "Person",
        "gender": "male",
        "date_of_birth": "1990-01-01",
        "phone": "0911000000",
    }
    first = client.post("/patients", headers=receptionist, json=body).json()["patient_id"]
    second = client.post("/patients", headers=receptionist, json=body).json()["patient_id"]
    assert first != second


def test_bad_patient_data_is_rejected(client, receptionist):
    base = {
        "first_name": "Test",
        "last_name": "Person",
        "gender": "male",
        "date_of_birth": "1990-01-01",
        "phone": "0911000000",
    }
    assert client.post("/patients", headers=receptionist, json={**base, "phone": "123"}).status_code == 422
    assert (
        client.post("/patients", headers=receptionist, json={**base, "date_of_birth": "2999-01-01"}).status_code
        == 422
    )


# ---------- Appointments ----------

def test_double_booking_is_blocked(client, receptionist, patient_id):
    body = {
        "patient_id": patient_id,
        "doctor_email": DOCTOR_EMAIL,
        "start_time": future(10, 9),
        "duration_minutes": 30,
    }
    assert client.post("/appointments", headers=receptionist, json=body).status_code == 201
    assert client.post("/appointments", headers=receptionist, json=body).status_code == 409


def test_doctor_cannot_book(client, doctor, patient_id):
    body = {
        "patient_id": patient_id,
        "doctor_email": DOCTOR_EMAIL,
        "start_time": future(11, 9),
        "duration_minutes": 30,
    }
    assert client.post("/appointments", headers=doctor, json=body).status_code == 403


# ---------- Medical records and prescriptions ----------

RECORD = {"chief_complaint": "Headache for 3 days", "diagnosis": "Tension headache"}


def test_only_doctor_writes_records(client, doctor, receptionist, admin, patient_id):
    body = {"patient_id": patient_id, **RECORD}
    assert client.post("/records", headers=doctor, json=body).status_code == 201
    assert client.post("/records", headers=receptionist, json=body).status_code == 403
    assert client.post("/records", headers=admin, json=body).status_code == 403


def test_receptionist_cannot_read_records(client, receptionist, admin, doctor, patient_id):
    url = f"/records/patient/{patient_id}"
    assert client.get(url, headers=receptionist).status_code == 403
    assert client.get(url, headers=admin).status_code == 200
    assert client.get(url, headers=doctor).status_code == 200


def test_prescription_rules(client, doctor, receptionist, admin, patient_id):
    record = client.post(
        "/records", headers=doctor, json={"patient_id": patient_id, **RECORD}
    ).json()
    body = {
        "patient_id": patient_id,
        "record_id": record["id"],
        "items": [
            {
                "medication_name": "Paracetamol",
                "dosage": "500mg",
                "frequency": "3 times a day",
                "duration_days": 3,
            }
        ],
    }
    assert client.post("/prescriptions", headers=receptionist, json=body).status_code == 403
    assert client.post("/prescriptions", headers=doctor, json=body).status_code == 201

    url = f"/prescriptions/patient/{patient_id}"
    assert client.get(url, headers=receptionist).status_code == 403
    assert client.get(url, headers=admin).status_code == 200


# ---------- Billing ----------

def test_billing_flow_and_rules(client, receptionist, doctor, patient_id):
    res = client.post(
        "/billing/invoices",
        headers=receptionist,
        json={
            "patient_id": patient_id,
            "items": [
                {"description": "Consultation", "quantity": 1, "unit_price": 500},
                {"description": "Lab test", "quantity": 2, "unit_price": 150},
            ],
        },
    )
    assert res.status_code == 201
    invoice = res.json()
    assert invoice["total"] == 800  # calculated by the server
    number = invoice["invoice_number"]

    pay = f"/billing/invoices/{number}/payments"
    res = client.post(pay, headers=receptionist, json={"amount": 300, "method": "cash"})
    assert res.status_code == 200
    assert res.json()["status"] == "partial"
    assert res.json()["balance"] == 500

    # More than the balance is not accepted
    assert client.post(pay, headers=receptionist, json={"amount": 600, "method": "cash"}).status_code == 400

    res = client.post(pay, headers=receptionist, json={"amount": 500, "method": "mobile_money"})
    assert res.json()["status"] == "paid"

    # Doctors cannot see billing
    assert client.get(f"/billing/invoices/{number}", headers=doctor).status_code == 403


# ---------- Reports and staff ----------

def test_only_admin_sees_reports(client, admin, doctor, receptionist):
    assert client.get("/reports/daily", headers=admin).status_code == 200
    assert client.get("/reports/daily", headers=doctor).status_code == 403
    assert client.get("/reports/daily", headers=receptionist).status_code == 403


def test_only_admin_manages_staff(client, receptionist, doctor):
    assert client.get("/users", headers=receptionist).status_code == 403
    assert client.get("/users", headers=doctor).status_code == 403


def test_blocked_user_cannot_login(client, admin):
    res = client.post(
        "/users",
        headers=admin,
        json={
            "email": "temp@test.com",
            "full_name": "Temp Staff",
            "password": "TempPass123",
            "role": "receptionist",
        },
    )
    user_id = res.json()["id"]
    login = {"username": "temp@test.com", "password": "TempPass123"}
    assert client.post("/auth/login", data=login).status_code == 200

    assert (
        client.patch(f"/users/{user_id}/active", headers=admin, json={"is_active": False}).status_code
        == 200
    )
    assert client.post("/auth/login", data=login).status_code == 401


def test_admin_cannot_block_self(client, admin):
    me = client.get("/auth/me", headers=admin).json()
    res = client.patch(f"/users/{me['id']}/active", headers=admin, json={"is_active": False})
    assert res.status_code == 400
    

# ---------- Patient profile and medical history ----------

def test_patient_update_rules(client, receptionist, doctor, patient_id):
    url = f"/patients/{patient_id}"
    res = client.patch(url, headers=receptionist, json={"address": "Bole, Addis Ababa"})
    assert res.status_code == 200
    assert res.json()["address"] == "Bole, Addis Ababa"
    assert client.patch(url, headers=doctor, json={"address": "Somewhere"}).status_code == 403
    assert client.patch(url, headers=receptionist, json={}).status_code == 400


def test_patient_count_and_filter(client, receptionist):
    res = client.get("/patients/count", headers=receptionist)
    assert res.status_code == 200
    assert res.json()["total"] >= 1

    res = client.get("/patients?gender=female", headers=receptionist)
    assert res.status_code == 200
    assert all(p["gender"] == "female" for p in res.json())


def test_medical_history_access(client, doctor, receptionist, admin, patient_id):
    url = f"/patients/{patient_id}/medical-history"
    body = {
        "blood_group": "O+",
        "allergies": ["Penicillin", " penicillin ", ""],
        "chronic_conditions": ["Asthma"],
    }
    assert client.put(url, headers=receptionist, json=body).status_code == 403
    assert client.put(url, headers=admin, json=body).status_code == 403

    res = client.put(url, headers=doctor, json=body)
    assert res.status_code == 200
    assert res.json()["allergies"] == ["Penicillin"]  # blanks and duplicates removed

    assert client.get(url, headers=receptionist).status_code == 403
    assert client.get(url, headers=admin).status_code == 200


def test_visits_hide_medical_content_from_receptionist(client, doctor, receptionist, patient_id):
    client.post(
        "/records",
        headers=doctor,
        json={
            "patient_id": patient_id,
            "chief_complaint": "Cough for 2 days",
            "diagnosis": "Common cold",
        },
    )
    url = f"/patients/{patient_id}/visits"
    receptionist_kinds = {v["kind"] for v in client.get(url, headers=receptionist).json()}
    doctor_kinds = {v["kind"] for v in client.get(url, headers=doctor).json()}
    assert "record" not in receptionist_kinds
    assert "record" in doctor_kinds
    

# ---------- Schedules, slots, rescheduling, no-show, waiting list ----------

@pytest.fixture(scope="session")
def doctor2(client, admin):
    return create_staff(client, admin, "doctor2@test.com", "Second Doctor", "doctor")


def next_weekday(weekday: int, hour: int, minute: int = 0) -> datetime:
    """The next date (at least 3 days ahead) that falls on the given weekday (0 = Monday)."""
    d = datetime.now() + timedelta(days=3)
    while d.weekday() != weekday:
        d += timedelta(days=1)
    return d.replace(hour=hour, minute=minute, second=0, microsecond=0)


def test_schedule_slots_and_rescheduling(client, admin, receptionist, doctor2, patient_id):
    url = "/doctors/doctor2@test.com/schedule"
    schedule = {"slot_minutes": 30, "blocks": [{"weekday": 0, "start": "09:00", "end": "12:00"}]}

    assert client.put(url, headers=receptionist, json=schedule).status_code == 403
    # a doctor can edit only their own schedule
    other = client.put("/doctors/doctor@test.com/schedule", headers=doctor2, json=schedule)
    assert other.status_code == 403
    assert client.put(url, headers=admin, json=schedule).status_code == 200

    overlap = {
        "slot_minutes": 30,
        "blocks": [
            {"weekday": 0, "start": "09:00", "end": "12:00"},
            {"weekday": 0, "start": "11:00", "end": "13:00"},
        ],
    }
    assert client.put(url, headers=admin, json=overlap).status_code == 422

    monday = next_weekday(0, 9)
    slots_url = f"/doctors/doctor2@test.com/slots?day={monday.date().isoformat()}"
    assert len(client.get(slots_url, headers=receptionist).json()) == 6  # 09:00 to 11:30

    base = {"patient_id": patient_id, "doctor_email": "doctor2@test.com", "duration_minutes": 30}
    afternoon = {**base, "start_time": next_weekday(0, 14).isoformat()}
    tuesday = {**base, "start_time": next_weekday(1, 9).isoformat()}
    assert client.post("/appointments", headers=receptionist, json=afternoon).status_code == 400
    assert client.post("/appointments", headers=receptionist, json=tuesday).status_code == 400

    res = client.post(
        "/appointments", headers=receptionist, json={**base, "start_time": monday.isoformat()}
    )
    assert res.status_code == 201
    appointment_id = res.json()["id"]
    assert len(client.get(slots_url, headers=receptionist).json()) == 5  # one slot is taken

    move = f"/appointments/{appointment_id}/reschedule"
    new_time = next_weekday(0, 10).isoformat()
    assert client.patch(move, headers=doctor2, json={"start_time": new_time}).status_code == 403
    res = client.patch(move, headers=receptionist, json={"start_time": new_time})
    assert res.status_code == 200
    assert res.json()["start_time"].startswith(new_time[:16])
    late = {"start_time": next_weekday(0, 15).isoformat()}
    assert client.patch(move, headers=receptionist, json=late).status_code == 400


def test_complete_and_no_show_rules(client, receptionist, doctor2, patient_id):
    body = {
        "patient_id": patient_id,
        "doctor_email": "doctor2@test.com",
        "start_time": next_weekday(0, 11).isoformat(),
        "duration_minutes": 30,
    }
    res = client.post("/appointments", headers=receptionist, json=body)
    assert res.status_code == 201
    url = f"/appointments/{res.json()['id']}/status"

    # a receptionist cannot complete an appointment
    assert client.patch(url, headers=receptionist, json={"status": "completed"}).status_code == 403
    res = client.patch(url, headers=doctor2, json={"status": "no_show"})
    assert res.status_code == 200
    assert res.json()["status"] == "no_show"
    # a closed appointment cannot be changed again
    assert client.patch(url, headers=doctor2, json={"status": "cancelled"}).status_code == 400


def test_waiting_list(client, receptionist, doctor, patient_id):
    body = {"patient_id": patient_id, "doctor_email": DOCTOR_EMAIL, "note": "Wants the earliest slot"}
    res = client.post("/waiting-list", headers=receptionist, json=body)
    assert res.status_code == 201
    entry_id = res.json()["id"]

    assert client.post("/waiting-list", headers=receptionist, json=body).status_code == 409
    assert client.post("/waiting-list", headers=doctor, json=body).status_code == 403

    waiting = client.get("/waiting-list", headers=receptionist).json()
    assert any(e["patient_id"] == patient_id for e in waiting)

    url = f"/waiting-list/{entry_id}/status"
    assert client.patch(url, headers=receptionist, json={"status": "booked"}).status_code == 200
    assert client.patch(url, headers=receptionist, json={"status": "cancelled"}).status_code == 400
    

# ---------- EMR fields and printing ----------

def test_emr_fields_and_print_log(client, doctor, receptionist, admin, patient_id):
    body = {
        "patient_id": patient_id,
        "chief_complaint": "Fever and cough",
        "diagnosis": "Viral infection",
        "symptoms": ["Fever", " fever ", "Cough", ""],
        "clinical_notes": "Throat red, chest clear",
        "blood_pressure": "118/76",
        "pulse_bpm": 88,
        "respiratory_rate": 18,
        "oxygen_saturation": 97,
        "height_cm": 172,
        "weight_kg": 70,
    }
    res = client.post("/records", headers=doctor, json=body)
    assert res.status_code == 201
    data = res.json()
    assert data["symptoms"] == ["Fever", "Cough"]  # blanks and duplicates removed
    assert data["pulse_bpm"] == 88

    # impossible values are rejected
    assert client.post("/records", headers=doctor, json={**body, "oxygen_saturation": 150}).status_code == 422
    assert client.post("/records", headers=doctor, json={**body, "pulse_bpm": 5}).status_code == 422

    item = {
        "medication_name": "Paracetamol",
        "dosage": "500mg",
        "frequency": "3 times a day",
        "duration_days": 3,
    }
    rx = client.post(
        "/prescriptions",
        headers=doctor,
        json={"patient_id": patient_id, "record_id": data["id"], "items": [item]},
    )
    assert rx.status_code == 201
    url = f"/prescriptions/{rx.json()['id']}/print"

    assert client.post(url, headers=receptionist).status_code == 403
    assert client.post(url, headers=doctor).status_code == 200
    assert client.post(url, headers=admin).status_code == 200

    # a cancelled prescription cannot be printed
    assert client.patch(f"/prescriptions/{rx.json()['id']}/cancel", headers=doctor).status_code == 200
    assert client.post(url, headers=doctor).status_code == 400
    

# ---------- Money in santim, refunds, expenses and monthly report ----------

def test_money_is_exact_to_the_santim(client, receptionist, patient_id):
    item = {"description": "Lab test", "quantity": 3, "unit_price": 150.55}
    res = client.post(
        "/billing/invoices", headers=receptionist, json={"patient_id": patient_id, "items": [item]}
    )
    assert res.status_code == 201
    assert res.json()["total"] == 451.65  # 3 x 150.55, with no rounding error

    too_precise = {**item, "unit_price": 1.005}  # a fraction of a santim
    res = client.post(
        "/billing/invoices",
        headers=receptionist,
        json={"patient_id": patient_id, "items": [too_precise]},
    )
    assert res.status_code == 422


def test_refund_rules(client, admin, receptionist, patient_id):
    res = client.post(
        "/billing/invoices",
        headers=receptionist,
        json={
            "patient_id": patient_id,
            "items": [{"description": "X-ray", "quantity": 1, "unit_price": 400}],
        },
    )
    number = res.json()["invoice_number"]
    pay = f"/billing/invoices/{number}/payments"
    refund = f"/billing/invoices/{number}/refunds"
    body = {"amount": 100, "method": "cash", "reason": "Wrong item"}

    # nothing is paid yet
    assert client.post(refund, headers=admin, json=body).status_code == 400

    res = client.post(pay, headers=receptionist, json={"amount": 400, "method": "cash"})
    assert res.json()["status"] == "paid"

    assert client.post(refund, headers=receptionist, json=body).status_code == 403
    assert client.post(refund, headers=admin, json={**body, "reason": ""}).status_code == 422
    assert client.post(refund, headers=admin, json={**body, "amount": 500}).status_code == 400

    res = client.post(refund, headers=admin, json=body)
    assert res.status_code == 200
    data = res.json()
    assert data["paid_amount"] == 300
    assert data["refunded_amount"] == 100
    assert data["balance"] == 100
    assert data["status"] == "partial"
    assert data["payments"][-1]["kind"] == "refund"
    assert len(data["payments"]) == 2  # the first payment is still there

    # the money can be collected again
    res = client.post(pay, headers=receptionist, json={"amount": 100, "method": "cash"})
    assert res.json()["status"] == "paid"

    # an invoice that has payments cannot be cancelled
    assert client.patch(f"/billing/invoices/{number}/cancel", headers=admin).status_code == 400

    # unpaid / partial list
    assert client.get("/billing/invoices?status=unpaid", headers=receptionist).status_code == 200


def test_expenses_and_monthly_report(client, admin, receptionist, doctor):
    today = clinic_now().date()
    body = {
        "description": "Gloves and masks",
        "category": "supplies",
        "amount": 1250.50,
        "spent_on": today.isoformat(),
    }
    assert client.post("/expenses", headers=receptionist, json=body).status_code == 403
    assert client.get("/expenses", headers=receptionist).status_code == 403
    future = {**body, "spent_on": (today + timedelta(days=2)).isoformat()}
    assert client.post("/expenses", headers=admin, json=future).status_code == 422

    before = client.get("/reports/monthly", headers=admin).json()

    res = client.post("/expenses", headers=admin, json=body)
    assert res.status_code == 201
    expense_id = res.json()["id"]

    after = client.get("/reports/monthly", headers=admin).json()
    assert round(after["expenses_total"] - before["expenses_total"], 2) == 1250.50
    assert after["expenses_by_category"]["supplies"] >= 1250.50
    assert abs(after["net_revenue"] - (after["collected"] - after["refunded"])) < 0.005
    assert abs(after["profit"] - (after["net_revenue"] - after["expenses_total"])) < 0.005
    assert after["collected"] > 0
    assert len(after["daily"]) >= 28

    assert client.get("/reports/monthly", headers=doctor).status_code == 403

    # a void expense stays in the records but leaves the totals
    void = f"/expenses/{expense_id}/void"
    assert client.patch(void, headers=admin, json={"reason": ""}).status_code == 422
    assert client.patch(void, headers=admin, json={"reason": "Entered twice"}).status_code == 200
    assert client.patch(void, headers=admin, json={"reason": "Again"}).status_code == 400
    final = client.get("/reports/monthly", headers=admin).json()
    assert round(final["expenses_total"] - before["expenses_total"], 2) == 0
    

# ---------- Dashboard ----------

def test_dashboard_is_role_aware(client, admin, receptionist, doctor):
    assert client.get("/dashboard").status_code == 401

    data = client.get("/dashboard", headers=admin).json()
    assert len(data["week"]) == 7
    assert data["net_revenue_today"] is not None
    assert data["outstanding_balance"] is not None

    reception = client.get("/dashboard", headers=receptionist).json()
    assert reception["waiting_count"] is not None
    assert reception["outstanding_balance"] is not None
    assert reception["net_revenue_today"] is None  # a receptionist never sees revenue

    mine = client.get("/dashboard", headers=doctor).json()
    assert mine["net_revenue_today"] is None
    assert mine["outstanding_balance"] is None
    assert mine["patients_registered_today"] is None
    assert all(item["doctor_email"] == DOCTOR_EMAIL for item in mine["schedule"])
    

# ---------- Login lockout ----------

def test_login_lockout_after_five_wrong_passwords(client, admin):
    res = client.post(
        "/users",
        headers=admin,
        json={
            "email": "lock@test.com",
            "full_name": "Lock Test",
            "password": "TempPass123",
            "role": "receptionist",
        },
    )
    assert res.status_code == 201

    wrong = {"username": "lock@test.com", "password": "wrong-password"}
    for _ in range(5):
        assert client.post("/auth/login", data=wrong).status_code == 401

    # even the correct password is refused while the account is locked
    right = {"username": "lock@test.com", "password": "TempPass123"}
    assert client.post("/auth/login", data=right).status_code == 429