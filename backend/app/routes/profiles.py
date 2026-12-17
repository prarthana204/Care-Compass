"""Elderly profile, caregiver association and doctor contact endpoints.

Access rules: the owning elderly user or a linked caregiver may read/update;
anyone else receives 403; a missing profile receives 404. `GET /` lists the
profiles the caller may access (own profile for elderly users, linked
profiles for caregivers) without exposing anyone else's data.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_accessible_profile, get_current_user, require_elderly
from ..models import ElderlyProfile, User
from ..schemas.common import Message
from ..schemas.profiles import (
    AddCaregiverRequest,
    CaregiverSummary,
    DoctorContactIn,
    DoctorContactOut,
    ElderlyProfileCreate,
    ElderlyProfileOut,
    ElderlyProfileUpdate,
)
from ..services.profiles import (
    add_caregiver,
    add_doctor,
    create_own_profile,
    list_profiles_for_user,
    serialize_profile,
    update_profile,
)

router = APIRouter(prefix="/api/v1/profiles", tags=["profiles"])


@router.get("", response_model=list[ElderlyProfileOut])
def list_profiles(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    """List every elderly profile the caller may access.

    Discovery endpoint for the frontend after login (Phase 3 Stage 0):
    an elderly user receives their own profile, a caregiver receives all
    profiles linked to their account, and a caregiver with no links
    receives an empty array. Unauthenticated callers get 401; no profile
    outside the caller's access can ever appear in the result.
    """
    return [serialize_profile(profile) for profile in list_profiles_for_user(db, user)]


@router.post(
    "/elderly",
    response_model=ElderlyProfileOut,
    status_code=status.HTTP_201_CREATED,
)
def create_profile(
    data: ElderlyProfileCreate,
    user: User = Depends(require_elderly),
    db: Session = Depends(get_db),
) -> dict:
    """Register the calling elderly user's own profile."""
    profile = create_own_profile(db, user, data)
    db.refresh(profile)
    return serialize_profile(profile)


@router.get("/elderly/{profile_id}", response_model=ElderlyProfileOut)
def get_profile(
    profile: ElderlyProfile = Depends(get_accessible_profile),
    db: Session = Depends(get_db),
) -> dict:
    """Retrieve a profile (owner or linked caregiver)."""
    return serialize_profile(profile)


@router.put("/elderly/{profile_id}", response_model=ElderlyProfileOut)
def update_profile_endpoint(
    data: ElderlyProfileUpdate,
    profile: ElderlyProfile = Depends(get_accessible_profile),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Update profile fields (name/language/timezone live on the linked user row).

    Accessible to the owner and linked caregivers for ordinary details, but
    the TIMEZONE (the day-boundary zone) is owner-only: a caregiver may not
    change sensitive ownership/security settings. Unknown fields such as
    `user_id`, `email` or `password` are not part of this schema and are
    ignored by validation, so ownership and credentials can never be
    altered through this endpoint.
    """
    fields = data.model_dump(exclude_unset=True)
    if fields.get("timezone") is not None and profile.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Timezone changes are controlled by the elderly profile owner",
        )
    update_profile(db, profile, data)
    db.refresh(profile)
    return serialize_profile(profile)


@router.post(
    "/elderly/{profile_id}/caregivers",
    response_model=Message,
    status_code=status.HTTP_201_CREATED,
)
def link_caregiver(
    data: AddCaregiverRequest,
    profile: ElderlyProfile = Depends(get_accessible_profile),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Message:
    """Associate a caregiver account with this elderly profile.

    Authorization: only the elderly profile's OWN account may grant access.
    Linked caregivers may view the caregiver list but cannot delegate
    further access to arbitrary accounts.
    """
    if profile.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the elderly person's own account can grant caregiver access",
        )
    add_caregiver(db, profile, data)
    return Message(detail="Caregiver linked to profile")


@router.get(
    "/elderly/{profile_id}/caregivers", response_model=list[CaregiverSummary]
)
def list_caregivers(
    profile: ElderlyProfile = Depends(get_accessible_profile),
) -> list[CaregiverSummary]:
    return [
        CaregiverSummary(
            id=link.caregiver.id,
            name=link.caregiver.name,
            email=link.caregiver.email,
            phone=link.caregiver.phone,
            relationship=link.relationship,
        )
        for link in profile.caregiver_links
    ]


@router.post(
    "/elderly/{profile_id}/doctors",
    response_model=DoctorContactOut,
    status_code=status.HTTP_201_CREATED,
)
def store_doctor(
    data: DoctorContactIn,
    profile: ElderlyProfile = Depends(get_accessible_profile),
    db: Session = Depends(get_db),
):
    """Store a doctor contact for this elderly profile."""
    return add_doctor(db, profile, data)
