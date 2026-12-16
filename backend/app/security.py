"""Password hashing and token helpers.

- Passwords: bcrypt (salted, one-way) — plaintext passwords are never stored.
- Tokens:    short-lived HS256 JWTs signed with the configured secret key.
"""

from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    """Hash a password with bcrypt (includes a per-password random salt)."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Constant-time verification of a password against its bcrypt hash."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_access_token(
    user_id: int, role: str, secret_key: str, expire_minutes: int
) -> str:
    """Create a signed JWT carrying the user id and role."""
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=expire_minutes),
    }
    return jwt.encode(payload, secret_key, algorithm=ALGORITHM)


def decode_access_token(token: str, secret_key: str) -> dict:
    """Decode and validate a JWT. Raises `jwt.PyJWTError` when invalid/expired."""
    return jwt.decode(token, secret_key, algorithms=[ALGORITHM])
