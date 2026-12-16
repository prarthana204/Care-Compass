"""Immutable daily report snapshots and their correction history.

A finalized daily report is frozen into `daily_report_snapshots`: the payload
holds a complete copy of the report (every task scheduled for that date,
titles/times/notes as they were, completion status, reporter, timestamps,
verification status, summary counts, the elderly person's timezone and the
generation/finalization timestamps).

Immutability rules (enforced by the service layer — insert-only, no update or
delete path exists anywhere in the API):

- A finalized report never changes when a task is edited, renamed,
  rescheduled, deactivated or deleted.
- Repeated finalization is rejected (unique constraint + service check) —
  the original snapshot is never silently overwritten.
- Corrections are recorded separately in `daily_report_amendments`.
"""

from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base, utcnow

# Bump when the snapshot payload structure changes; stored in every row and
# inside the payload so future readers can detect the format they are in.
REPORT_SCHEMA_VERSION = 1


class DailyReportSnapshot(Base):
    """Frozen copy of one elderly profile's report for one local date."""

    __tablename__ = "daily_report_snapshots"
    __table_args__ = (
        UniqueConstraint(
            "elderly_profile_id",
            "report_date",
            name="uq_daily_report_snapshot_date",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    elderly_profile_id: Mapped[int] = mapped_column(
        ForeignKey("elderly_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    report_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    # IANA timezone the report date was interpreted in (e.g. Asia/Kolkata).
    timezone: Mapped[str] = mapped_column(String(40), nullable=False, default="UTC")
    # Complete frozen report: date, timezone, generated_at, finalized_at,
    # schema_version, summary{total, completed, missing, self_reported,
    # verified} and rows[task_id, title, time_label, notes, status,
    # reported_at, reported_by, reported_by_user_id].
    payload: Mapped[dict] = mapped_column(JSON, nullable=False)
    # sha256 of the canonical JSON payload — integrity fingerprint.
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    schema_version: Mapped[int] = mapped_column(
        Integer, nullable=False, default=REPORT_SCHEMA_VERSION
    )
    generated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    finalized_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    finalized_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )

    finalized_by = relationship("User", lazy="joined")
    amendments = relationship(
        "DailyReportAmendment",
        back_populates="snapshot",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class DailyReportAmendment(Base):
    """Append-only correction history for a finalized report.

    The original snapshot is never modified; a human-recorded reason is kept
    here, referencing the frozen snapshot it annotates.
    """

    __tablename__ = "daily_report_amendments"

    id: Mapped[int] = mapped_column(primary_key=True)
    elderly_profile_id: Mapped[int] = mapped_column(
        ForeignKey("elderly_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    report_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    snapshot_id: Mapped[int] = mapped_column(
        ForeignKey("daily_report_snapshots.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    recorded_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )

    snapshot = relationship("DailyReportSnapshot", back_populates="amendments")
    recorded_by = relationship("User", lazy="joined")
