"""Declarative base for all SQLAlchemy models plus a shared timestamp helper.

Tables are created by Alembic migrations in development/production and by
`Base.metadata.create_all()` during tests.
"""

from datetime import datetime, timezone

from sqlalchemy.orm import DeclarativeBase


def utcnow() -> datetime:
    """Naive UTC timestamp with microsecond precision.

    SQLite's `CURRENT_TIMESTAMP` only has second precision, which would make
    ordering of messages/events created in the same second unreliable.
    Values are stored and compared as UTC.
    """
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Base(DeclarativeBase):
    """Base class for every ORM model."""
