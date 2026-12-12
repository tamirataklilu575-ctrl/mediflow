from fastapi import APIRouter, Depends, HTTPException

from app.core.security import hash_password
from app.deps import require_roles
from app.models.user import Role, User
from app.routers.auth import to_out
from app.schemas.user import StaffCreate, UserOut

router = APIRouter(prefix="/users", tags=["users"])


@router.post("", response_model=UserOut, status_code=201)
async def create_staff(
    data: StaffCreate, _admin: User = Depends(require_roles(Role.admin))
):
    """Admin only: create a doctor, receptionist, or another admin."""
    if await User.find_one(User.email == data.email.lower()):
        raise HTTPException(status_code=400, detail="Email already exists")
    user = User(
        email=data.email.lower(),
        full_name=data.full_name,
        hashed_password=hash_password(data.password),
        role=data.role,
    )
    await user.insert()
    return to_out(user)


@router.get("", response_model=list[UserOut])
async def list_staff(_admin: User = Depends(require_roles(Role.admin))):
    users = await User.find_all().to_list()
    return [to_out(u) for u in users]


@router.get("/doctors", response_model=list[UserOut])
async def list_doctors(
    _user: User = Depends(require_roles(Role.admin, Role.receptionist)),
):
    """Admin and receptionist: active doctors, for booking appointments."""
    doctors = await User.find(User.role == Role.doctor, User.is_active == True).to_list()  # noqa: E712
    return [to_out(d) for d in doctors]