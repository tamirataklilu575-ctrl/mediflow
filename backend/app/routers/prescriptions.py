from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException

from app.core.audit import audit
from app.deps import require_roles
from app.models.medical_record import MedicalRecord
from app.models.patient import Patient
from app.models.prescription import Prescription, PrescriptionItem, PrescriptionStatus
from app.models.user import Role, User
from app.schemas.prescription import ItemIn, PrescriptionCreate, PrescriptionOut

router = APIRouter(prefix="/prescriptions", tags=["prescriptions"])

CAN_WRITE = require_roles(Role.doctor)
CAN_READ = require_roles(Role.doctor, Role.admin)


def to_out(p: Prescription) -> PrescriptionOut:
    return PrescriptionOut(
        id=str(p.id),
        patient_id=p.patient_id,
        doctor_email=p.doctor_email,
        record_id=p.record_id,
        items=[ItemIn(**item.model_dump()) for item in p.items],
        status=p.status,
        created_at=p.created_at,
    )


@router.post("", response_model=PrescriptionOut, status_code=201)
async def create_prescription(data: PrescriptionCreate, user: User = Depends(CAN_WRITE)):
    patient = await Patient.find_one(Patient.patient_id == data.patient_id.upper())
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    record = await MedicalRecord.get(data.record_id)
    if (
        not record
        or record.doctor_email != user.email
        or record.patient_id != patient.patient_id
    ):
        raise HTTPException(
            status_code=404, detail="Medical record not found for this doctor and patient"
        )

    prescription = Prescription(
        patient_id=patient.patient_id,
        doctor_email=user.email,
        record_id=str(data.record_id),
        items=[PrescriptionItem(**item.model_dump()) for item in data.items],
    )
    await prescription.insert()
    await audit(
        user.email, "prescription_created", "prescription", str(prescription.id), patient.patient_id
    )
    return to_out(prescription)


@router.get("/patient/{patient_id}", response_model=list[PrescriptionOut])
async def patient_prescriptions(patient_id: str, user: User = Depends(CAN_READ)):
    items = (
        await Prescription.find(Prescription.patient_id == patient_id.upper())
        .sort("-created_at")
        .to_list()
    )
    await audit(user.email, "prescriptions_viewed", "patient", patient_id.upper())
    return [to_out(p) for p in items]


@router.patch("/{prescription_id}/cancel", response_model=PrescriptionOut)
async def cancel_prescription(
    prescription_id: PydanticObjectId, user: User = Depends(CAN_WRITE)
):
    prescription = await Prescription.get(prescription_id)
    if not prescription:
        raise HTTPException(status_code=404, detail="Prescription not found")
    if prescription.doctor_email != user.email:
        raise HTTPException(status_code=403, detail="Only the prescribing doctor can cancel")
    if prescription.status != PrescriptionStatus.active:
        raise HTTPException(status_code=400, detail="Prescription is not active")

    prescription.status = PrescriptionStatus.cancelled
    await prescription.save()
    await audit(
        user.email,
        "prescription_cancelled",
        "prescription",
        str(prescription.id),
        prescription.patient_id,
    )
    return to_out(prescription)


@router.post("/{prescription_id}/print")
async def log_print(prescription_id: PydanticObjectId, user: User = Depends(CAN_READ)):
    """Writes to the audit log that a prescription is being printed."""
    prescription = await Prescription.get(prescription_id)
    if not prescription:
        raise HTTPException(status_code=404, detail="Prescription not found")
    if prescription.status != PrescriptionStatus.active:
        raise HTTPException(status_code=400, detail="Only active prescriptions can be printed")
    await audit(
        user.email,
        "prescription_printed",
        "prescription",
        str(prescription.id),
        prescription.patient_id,
    )
    return {"logged": True}