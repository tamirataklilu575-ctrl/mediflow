from datetime import datetime, timedelta

from tests.conftest import DOCTOR_EMAIL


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