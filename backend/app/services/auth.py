"""Registration and login business logic."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import User
from ..schemas.auth import LoginRequest, RegisterRequest
from ..security import create_access_token, hash_password, verify_password


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def register_user(db: Session, data: RegisterRequest) -> User:
    """Create a new account. Plaintext passwords are never stored."""
    email = _normalize_email(data.email)
    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    settings = get_settings()
    user = User(
        email=email,
        password_hash=hash_password(data.password),
        name=data.name.strip(),
        role=data.role,
        language=data.language,
        phone=data.phone,
        timezone=settings.timezone,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def login_user(db: Session, data: LoginRequest) -> tuple[User, str]:
    """Verify credentials and issue a signed access token."""
    email = _normalize_email(data.email)
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    settings = get_settings()
    token = create_access_token(
        user_id=user.id,
        role=user.role,
        secret_key=settings.secret_key,
        expire_minutes=settings.access_token_expire_minutes,
    )
    return user, token
