import os

# Tests use their own database. This must be set BEFORE the app is imported.
os.environ["MONGODB_DB_NAME"] = "mediflow_test"

import pytest
from fastapi.testclient import TestClient
from pymongo import MongoClient

from app.core.config import settings
from app.main import app

TEST_DB = "mediflow_test"
DOCTOR_EMAIL = "doctor@test.com"
STAFF_PASSWORD = "StaffPass123"


def _drop_test_db():
    # Safety: never touch the real database
    assert settings.mongodb_db_name == TEST_DB
    mongo = MongoClient(settings.mongodb_url)
    mongo.drop_database(TEST_DB)
    mongo.close()


@pytest.fixture(scope="session")
def client():
    _drop_test_db()
    with TestClient(app) as c:
        yield c
    _drop_test_db()


def login(client, email, password):
    res = client.post("/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def create_staff(client, admin, email, name, role):
    res = client.post(
        "/users",
        headers=admin,
        json={"email": email, "full_name": name, "password": STAFF_PASSWORD, "role": role},
    )
    assert res.status_code == 201, res.text
    return login(client, email, STAFF_PASSWORD)


@pytest.fixture(scope="session")
def admin(client):
    res = client.post(
        "/auth/setup",
        json={"email": "admin@test.com", "full_name": "Test Admin", "password": "AdminPass123"},
    )
    assert res.status_code == 201, res.text
    return login(client, "admin@test.com", "AdminPass123")


@pytest.fixture(scope="session")
def doctor(client, admin):
    return create_staff(client, admin, DOCTOR_EMAIL, "Test Doctor", "doctor")


@pytest.fixture(scope="session")
def receptionist(client, admin):
    return create_staff(client, admin, "reception@test.com", "Test Receptionist", "receptionist")


@pytest.fixture(scope="session")
def patient_id(client, receptionist):
    res = client.post(
        "/patients",
        headers=receptionist,
        json={
            "first_name": "Abebe",
            "last_name": "Kebede",
            "gender": "male",
            "date_of_birth": "1990-05-12",
            "phone": "0911223344",
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["patient_id"]