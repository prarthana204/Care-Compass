"""Elderly profiles, caregiver associations and doctor contacts."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base, utcnow


class ElderlyProfile(Base):
    """Care profile of an elderly person. One profile per elderly user account."""

    __tablename__ = "elderly_profiles"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    age: Mapped[int | None] = mapped_column(nullable=True)
    phone: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    address: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, onupdate=utcnow
    )

    user = relationship("User", lazy="joined")
    caregiver_links = relationship(
        "CaregiverLink",
        back_populates="profile",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    doctors = relationship(
        "DoctorContact",
        back_populates="profile",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class CaregiverLink(Base):
    """Association between a caregiver account and an elderly profile.

    Authorization rule: a caregiver may only touch an elderly profile's data
    when a link row exists here (or when they own the profile).
    """

    __tablename__ = "caregiver_links"
    __table_args__ = (
        UniqueConstraint(
            "caregiver_user_id", "elderly_profile_id", name="uq_caregiver_profile"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    caregiver_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    elderly_profile_id: Mapped[int] = mapped_column(
        ForeignKey("elderly_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )

    # Defined before the `relationship` column below so the class-body name
    # `relationship` still refers to sqlalchemy.orm.relationship here.
    profile = relationship("ElderlyProfile", back_populates="caregiver_links")
    caregiver = relationship("User", lazy="joined")

    # The association's relationship label ("daughter", "son", ...).
    relationship: Mapped[str] = mapped_column(String(80), nullable=False, default="")


class DoctorContact(Base):
    """Doctor contact details belonging to an elderly profile."""

    __tablename__ = "doctor_contacts"

    id: Mapped[int] = mapped_column(primary_key=True)
    elderly_profile_id: Mapped[int] = mapped_column(
        ForeignKey("elderly_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    specialty: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    clinic: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    email: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    phone: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )

    profile = relationship("ElderlyProfile", back_populates="doctors")
