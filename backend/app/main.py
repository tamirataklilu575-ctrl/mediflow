from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core import database
from app.routers import (
    appointments,
    audit,
    auth,
    billing,
    medical_records,
    patients,
    prescriptions,
    reports,
    users,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await database.init_db()
    yield
    await database.close_db()


app = FastAPI(title="MediFlow API", version="0.8.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(patients.router)
app.include_router(appointments.router)
app.include_router(medical_records.router)
app.include_router(prescriptions.router)
app.include_router(billing.router)
app.include_router(reports.router)
app.include_router(audit.router)


@app.get("/health")
async def health():
    await database.client.admin.command("ping")
    return {"status": "ok", "service": "mediflow-api", "database": "connected"}