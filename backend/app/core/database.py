from beanie import init_beanie
from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.models.patient import Patient
from app.models.user import User
from app.models.appointment import Appointment

client: AsyncIOMotorClient | None = None


async def init_db() -> None:
    global client
    client = AsyncIOMotorClient(settings.mongodb_url)
    await init_beanie(
        database=client[settings.mongodb_db_name],
        document_models=[User, Patient, Appointment],
    )


async def close_db() -> None:
    if client:
        client.close()
