import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm

from app.core.audit import audit
from app.core.security import create_access_token, hash_password, verify_password
from app.deps import get_current_user
from app.models.user import Role, User
from app.schemas.user import Token, UserCreate, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])

# After 5 wrong passwords an email is locked for 15 minutes.
# (Kept in memory: it resets if the server restarts.)
MAX_FAILED_LOGINS = 5
LOCK_SECONDS = 15 * 60
_failed: dict[str, deque] = defaultdict(deque)


def recent_failures(email: str) -> int:
    attempts = _failed.get(email)
    if not attempts:
        return 0
    now = time.monotonic()
    while attempts and now - attempts[0] > LOCK_SECONDS:
        attempts.popleft()
    if not attempts:
        del _failed[email]
        return 0
    return len(attempts)


def record_failure(email: str) -> int:
    _failed[email].append(time.monotonic())
    return len(_failed[email])


def to_out(user: User) -> UserOut:
    return UserOut(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=user.is_active,
    )


@router.post("/setup", response_model=UserOut, status_code=201)
async def setup_first_admin(data: UserCreate):
    """Creates the very first admin. Works only when there are no users yet."""
    if await User.count() > 0:
        raise HTTPException(status_code=403, detail="Setup already done")
    user = User(
        email=data.email.lower(),
        full_name=data.full_name,
        hashed_password=hash_password(data.password),
        role=Role.admin,
    )
    await user.insert()
    return to_out(user)


@router.post("/login", response_model=Token)
async def login(form: OAuth2PasswordRequestForm = Depends()):
    # In the form, "username" means the email.
    email = form.username.lower()

    if recent_failures(email) >= MAX_FAILED_LOGINS:
        raise HTTPException(
            status_code=429, detail="Too many failed attempts. Try again in 15 minutes."
        )

    user = await User.find_one(User.email == email)
    if (
        not user
        or not user.is_active
        or not verify_password(form.password, user.hashed_password)
    ):
        count = record_failure(email)
        await audit(email, "login_failed")
        if count == MAX_FAILED_LOGINS:
            await audit(email, "login_locked")
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    _failed.pop(email, None)
    await audit(user.email, "login_success")
    return Token(access_token=create_access_token(user.email, user.role.value))


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)):
    return to_out(user)