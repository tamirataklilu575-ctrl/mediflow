from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core import database
from app.core.config import settings
from app.routers import (
    appointments,
    audit,
    auth,
    billing,
    dashboard,
    expenses, 
    medical_history,
    medical_records,
    patients,
    prescriptions,
    reports,
    schedules,
    users,
    waiting_list,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await database.init_db()
    yield
    await database.close_db()


app = FastAPI(title="MediFlow API", version="1.1.0", lifespan=lifespan)

origins = [o.strip() for o in settings.allowed_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(users.router)
app.include_router(patients.router)
app.include_router(medical_history.router)
app.include_router(schedules.router)
app.include_router(appointments.router)
app.include_router(waiting_list.router)
app.include_router(medical_records.router)
app.include_router(prescriptions.router)
app.include_router(billing.router)
app.include_router(expenses.router)
app.include_router(reports.router)
app.include_router(audit.router)


@app.get("/health")
async def health():
    await database.client.admin.command("ping")
    return {"status": "ok", "service": "mediflow-api", "database": "connected"}