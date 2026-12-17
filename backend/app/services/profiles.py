"""Elderly profile, caregiver association and doctor contact logic."""

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..models import CaregiverLink, DoctorContact, ElderlyProfile, User
from ..schemas.profiles import (
    AddCaregiverRequest,
    CaregiverSummary,
    DoctorContactIn,
    ElderlyProfileCreate,
    ElderlyProfileUpdate,
)


def create_own_profile(
    db: Session, user: User, data: ElderlyProfileCreate
) -> ElderlyProfile:
    """Register the elderly profile belonging to the calling elderly user."""
    existing = db.scalar(
        select(ElderlyProfile).where(ElderlyProfile.user_id == user.id)
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This user already has an elderly profile",
        )

    profile = ElderlyProfile(
        user_id=user.id,
        age=data.age,
        phone=data.phone,
        address=data.address,
        notes=data.notes,
    )
    if data.name:
        user.name = data.name.strip()
    if data.language:
        user.language = data.language
    if data.timezone:
        user.timezone = data.timezone
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


def update_profile(
    db: Session, profile: ElderlyProfile, data: ElderlyProfileUpdate
) -> ElderlyProfile:
    """Partial update; `name`, `language` and `timezone` live on the user row."""
    fields = data.model_dump(exclude_unset=True)
    if "name" in fields and fields["name"] is not None:
        profile.user.name = fields.pop("name").strip()
    if "language" in fields and fields["language"] is not None:
        profile.user.language = fields.pop("language")
    if "timezone" in fields and fields["timezone"] is not None:
        profile.user.timezone = fields.pop("timezone")
    for key, value in fields.items():
        if value is not None:
            setattr(profile, key, value)
    db.commit()
    db.refresh(profile)
    return profile


def list_profiles_for_user(db: Session, user: User) -> list[ElderlyProfile]:
    """Every elderly profile the user is authorized to act on.

    - An elderly user receives their OWN profile (0 or 1 — profiles are
      1:1 with elderly accounts).
    - A caregiver receives every profile linked to their account through
      `caregiver_links`; a caregiver with no links receives an empty list.
    - Anyone else's profile can never appear: authorization is enforced
      by construction of this query, not by filtering afterwards.
    """
    linked = select(CaregiverLink.elderly_profile_id).where(
        CaregiverLink.caregiver_user_id == user.id
    )
    stmt = (
        select(ElderlyProfile)
        .where(
            or_(
                ElderlyProfile.user_id == user.id,
                ElderlyProfile.id.in_(linked),
            )
        )
        .order_by(ElderlyProfile.id)
    )
    return list(db.scalars(stmt).unique().all())


def serialize_profile(profile: ElderlyProfile) -> dict:
    """Build the profile response including caregivers and doctors."""
    caregivers = [
        CaregiverSummary(
            id=link.caregiver.id,
            name=link.caregiver.name,
            email=link.caregiver.email,
            phone=link.caregiver.phone,
            relationship=link.relationship,
        )
        for link in profile.caregiver_links
    ]
    return {
        "id": profile.id,
        "name": profile.user.name,
        "email": profile.user.email,
        "language": profile.user.language,
        "timezone": profile.user.timezone,
        "age": profile.age,
        "phone": profile.phone,
        "address": profile.address,
        "notes": profile.notes,
        "caregivers": caregivers,
        "doctors": profile.doctors,
        "created_at": profile.created_at,
    }


def add_caregiver(
    db: Session,
    profile: ElderlyProfile,
    data: AddCaregiverRequest,
) -> CaregiverLink:
    """Associate a caregiver account with this elderly profile."""
    caregiver = db.scalar(
        select(User).where(User.email == data.caregiver_email.strip().lower())
    )
    if caregiver is None or caregiver.role != "caregiver":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No caregiver account found with that email",
        )

    existing = db.scalar(
        select(CaregiverLink).where(
            CaregiverLink.caregiver_user_id == caregiver.id,
            CaregiverLink.elderly_profile_id == profile.id,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This caregiver is already linked to the profile",
        )

    link = CaregiverLink(
        caregiver_user_id=caregiver.id,
        elderly_profile_id=profile.id,
        relationship=data.relationship,
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return link


def add_doctor(
    db: Session, profile: ElderlyProfile, data: DoctorContactIn
) -> DoctorContact:
    """Store a doctor contact for this elderly profile."""
    doctor = DoctorContact(
        elderly_profile_id=profile.id,
        name=data.name.strip(),
        specialty=data.specialty,
        clinic=data.clinic,
        email=data.email,
        phone=data.phone,
    )
    db.add(doctor)
    db.commit()
    db.refresh(doctor)
    return doctor
