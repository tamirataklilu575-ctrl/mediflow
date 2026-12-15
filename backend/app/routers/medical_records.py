from datetime import datetime, timezone

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException

from app.core.audit import audit
from app.deps import require_roles
from app.models.appointment import Appointment, AppointmentStatus
from app.models.medical_record import MedicalRecord
from app.models.patient import Patient
from app.models.user import Role, User
from app.schemas.medical_record import RecordCreate, RecordOut, RecordUpdate

router = APIRouter(prefix="/records", tags=["medical records"])

CAN_WRITE = require_roles(Role.doctor)
CAN_READ = require_roles(Role.doctor, Role.admin)


def to_out(r: MedicalRecord) -> RecordOut:
    return RecordOut(
        id=str(r.id),
        patient_id=r.patient_id,
        doctor_email=r.doctor_email,
        appointment_id=r.appointment_id,
        chief_complaint=r.chief_complaint,
        symptoms=r.symptoms,
        diagnosis=r.diagnosis,
        clinical_notes=r.clinical_notes,
        treatment_notes=r.treatment_notes,
        blood_pressure=r.blood_pressure,
        temperature_c=r.temperature_c,
        pulse_bpm=r.pulse_bpm,
        respiratory_rate=r.respiratory_rate,
        oxygen_saturation=r.oxygen_saturation,
        height_cm=r.height_cm,
        weight_kg=r.weight_kg,
        created_at=r.created_at,
    )


@router.post("", response_model=RecordOut, status_code=201)
async def create_record(data: RecordCreate, user: User = Depends(CAN_WRITE)):
    patient = await Patient.find_one(Patient.patient_id == data.patient_id.upper())
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    appointment = None
    if data.appointment_id:
        appointment = await Appointment.get(data.appointment_id)
        if (
            not appointment
            or appointment.doctor_email != user.email
            or appointment.patient_id != patient.patient_id
        ):
            raise HTTPException(
                status_code=404, detail="Appointment not found for this doctor and patient"
            )
        if appointment.status != AppointmentStatus.scheduled:
            raise HTTPException(status_code=400, detail="Appointment is not scheduled")

    record = MedicalRecord(
        patient_id=patient.patient_id,
        doctor_email=user.email,
        appointment_id=str(data.appointment_id) if data.appointment_id else None,
        chief_complaint=data.chief_complaint,
        symptoms=data.symptoms,
        diagnosis=data.diagnosis,
        clinical_notes=data.clinical_notes,
        treatment_notes=data.treatment_notes,
        blood_pressure=data.blood_pressure,
        temperature_c=data.temperature_c,
        pulse_bpm=data.pulse_bpm,
        respiratory_rate=data.respiratory_rate,
        oxygen_saturation=data.oxygen_saturation,
        height_cm=data.height_cm,
        weight_kg=data.weight_kg,
    )
    await record.insert()

    if appointment:  # the visit happened, so close the appointment
        appointment.status = AppointmentStatus.completed
        await appointment.save()

    await audit(user.email, "record_created", "medical_record", str(record.id), patient.patient_id)
    return to_out(record)


@router.get("/patient/{patient_id}", response_model=list[RecordOut])
async def patient_history(patient_id: str, user: User = Depends(CAN_READ)):
    records = (
        await MedicalRecord.find(MedicalRecord.patient_id == patient_id.upper())
        .sort("-created_at")
        .to_list()
    )
    await audit(user.email, "records_viewed", "patient", patient_id.upper())
    return [to_out(r) for r in records]


@router.patch("/{record_id}", response_model=RecordOut)
async def update_record(
    record_id: PydanticObjectId, data: RecordUpdate, user: User = Depends(CAN_WRITE)
):
    record = await MedicalRecord.get(record_id)
    if not record:
        raise HTTPException(status_code=404, detail="Record not found")
    if record.doctor_email != user.email:
        raise HTTPException(status_code=403, detail="Only the doctor who wrote it can edit")

    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(record, field, value)
    record.updated_at = datetime.now(timezone.utc)
    await record.save()
    await audit(user.email, "record_updated", "medical_record", str(record.id), record.patient_id)
    return to_out(record)