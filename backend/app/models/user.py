"""User accounts (elderly / caregiver roles) with secure password storage."""

import enum
from datetime import datetime

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base, utcnow


class UserRole(str, enum.Enum):
    ELDERLY = "elderly"
    CAREGIVER = "caregiver"


class Language(str, enum.Enum):
    EN = "en"
    HI = "hi"
    BN = "bn"


class User(Base):
    """Login identity for an elderly person or a caregiver/family member.

    Passwords are stored only as bcrypt hashes — never in plaintext.
    """

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    role: Mapped[str] = mapped_column(String(20), nullable=False)  # UserRole values
    language: Mapped[str] = mapped_column(String(2), nullable=False, default="en")  # Language values
    # IANA timezone (e.g. Asia/Kolkata) used to resolve the local day for
    # default-dated requests. New accounts default to Asia/Kolkata
    # (config.TIMEZONE); EXISTING rows keep whatever value they already
    # have — no stored dates are ever converted.
    timezone: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="Asia/Kolkata",
        server_default="Asia/Kolkata",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )
