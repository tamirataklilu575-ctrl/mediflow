from beanie import init_beanie
from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.models.appointment import Appointment
from app.models.audit_log import AuditLog
from app.models.doctor_schedule import DoctorSchedule
from app.models.invoice import Invoice
from app.models.medical_history import MedicalHistory
from app.models.medical_record import MedicalRecord
from app.models.patient import Patient
from app.models.prescription import Prescription
from app.models.user import User
from app.models.waiting_entry import WaitingEntry
from app.models.expense import Expense

client: AsyncIOMotorClient | None = None


async def init_db() -> None:
    global client
    client = AsyncIOMotorClient(settings.mongodb_url)
    await init_beanie(
        database=client[settings.mongodb_db_name],
        document_models=[
            User,
            Patient,
            Appointment,
            DoctorSchedule,
            WaitingEntry,
            MedicalRecord,
            MedicalHistory,
            Prescription,
            Invoice,
            Expense,
            AuditLog,
        ],
    )


async def close_db() -> None:
    if client:
        client.close()