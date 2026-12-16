"""Daily checklist tasks and per-day completion records."""

from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base, utcnow

# Completion provenance — reports must distinguish self-reported from
# independently verified completions. This phase only ever writes
# SELF_REPORTED; no verification mechanism exists yet.
VERIFICATION_SELF_REPORTED = "self_reported"
VERIFICATION_VERIFIED = "verified"


class DailyTask(Base):
    """A recurring daily task of an elderly profile's checklist."""

    __tablename__ = "daily_tasks"

    id: Mapped[int] = mapped_column(primary_key=True)
    elderly_profile_id: Mapped[int] = mapped_column(
        ForeignKey("elderly_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    time_label: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    active: Mapped[bool] = mapped_column(nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, onupdate=utcnow
    )

    profile = relationship("ElderlyProfile", lazy="joined")
    completions = relationship(
        "TaskCompletion",
        back_populates="task",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class TaskCompletion(Base):
    """One task marked complete on one date.

    Unique per (task, date): completing twice is idempotent; undoing removes
    the row. `reported_by_user_id` records who reported the completion.
    """

    __tablename__ = "task_completions"
    __table_args__ = (
        UniqueConstraint("task_id", "completed_date", name="uq_task_completion_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[int] = mapped_column(
        ForeignKey("daily_tasks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    completed_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    reported_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )
    reported_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    verification_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=VERIFICATION_SELF_REPORTED
    )

    task = relationship("DailyTask", back_populates="completions")
    reported_by = relationship("User", lazy="joined")
