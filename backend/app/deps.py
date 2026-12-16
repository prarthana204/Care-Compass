"""Authentication and authorization dependencies.

- `get_current_user`: resolves the Bearer token to a User (401 otherwise).
- `require_elderly` / `require_caregiver`: role gates (403 otherwise).
- `get_accessible_profile`: loads an elderly profile and enforces that the
  current user may touch it — the owner (elderly user) or a linked caregiver.
  Another family's profile yields 403; a missing profile yields 404.
"""

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .database import get_db
from .models import CaregiverLink, ElderlyProfile, User
from .security import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)

_credentials_error = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Not authenticated",
    headers={"WWW-Authenticate": "Bearer"},
)


def _invalid_token_error(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Return the authenticated user from the Authorization: Bearer header."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _credentials_error

    settings = get_settings()
    try:
        payload = decode_access_token(credentials.credentials, settings.secret_key)
    except Exception:  # invalid signature, malformed or expired token
        raise _invalid_token_error("Invalid or expired token")

    user = db.scalar(select(User).where(User.id == int(payload["sub"])))
    if user is None:
        raise _invalid_token_error("Invalid or expired token")
    return user


def require_elderly(user: User = Depends(get_current_user)) -> User:
    if user.role != "elderly":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This endpoint is for elderly users only",
        )
    return user


def require_caregiver(user: User = Depends(get_current_user)) -> User:
    if user.role != "caregiver":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This endpoint is for caregivers only",
        )
    return user


def user_can_access_profile(db: Session, user: User, profile: ElderlyProfile) -> bool:
    """Owner or linked caregiver may access; anyone else may not."""
    if profile.user_id == user.id:
        return True
    link = db.scalar(
        select(CaregiverLink).where(
            CaregiverLink.caregiver_user_id == user.id,
            CaregiverLink.elderly_profile_id == profile.id,
        )
    )
    return link is not None


def get_accessible_profile(
    profile_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ElderlyProfile:
    """Load an elderly profile the current user is authorized to use."""
    profile = db.get(ElderlyProfile, profile_id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Elderly profile not found"
        )
    if not user_can_access_profile(db, user, profile):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this profile",
        )
    return profile
