"""Recurring appointment schedules, cycles and cycle history events."""

from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base, utcnow

# Cycle stages — identical to the frontend's CycleStage values.
# A "request" (email asking the doctor for a slot) is NEVER a confirmation.
STAGE_DAY1_REMINDER = "day1Reminder"
STAGE_DAY3_QUESTION = "day3Question"
STAGE_ELDERLY_NO_RESPONSE = "elderlyNoResponse"
STAGE_REQUEST_DECLINED = "requestDeclined"
STAGE_REQUEST_SENT = "requestSent"
STAGE_AWAITING_DOCTOR_REPLY = "awaitingDoctorReply"
STAGE_CONFIRMED = "confirmed"
STAGE_BOOKED_DIRECTLY = "bookedDirectly"

# Consent status of the elderly person for the current cycle.
CONSENT_PENDING = "pending"
CONSENT_YES = "yes"
CONSENT_NO = "no"
CONSENT_NO_RESPONSE = "no_response"

# Appointment request status (NO email is ever sent by this backend).
REQUEST_NONE = "none"
REQUEST_READY = "ready_to_send"
# `sent` is RESERVED: only a future email-provider integration may set it,
# and only after the provider confirms successful delivery. No endpoint in
# this phase can produce this value.
REQUEST_SENT = "sent"


class RecurringSchedule(Base):
    """Recurring appointment schedule for an elderly profile."""

    __tablename__ = "recurring_schedules"

    id: Mapped[int] = mapped_column(primary_key=True)
    elderly_profile_id: Mapped[int] = mapped_column(
        ForeignKey("elderly_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    frequency: Mapped[str] = mapped_column(String(20), nullable=False)  # monthly | weekly
    day_of_month: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    time: Mapped[str] = mapped_column(String(20), nullable=False, default="10:30")
    reason: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, onupdate=utcnow
    )

    profile = relationship("ElderlyProfile", lazy="joined")


class AppointmentCycle(Base):
    """One booking cycle of the recurring-appointment agent.

    State machine (mirrors the frontend's VALID_TRANSITIONS table):
      day1Reminder        -> day3Question | bookedDirectly
      day3Question        -> requestSent | requestDeclined | elderlyNoResponse | bookedDirectly
      elderlyNoResponse   -> day3Question | requestSent | requestDeclined | bookedDirectly
      requestDeclined     -> day3Question | bookedDirectly
      requestSent         -> awaitingDoctorReply | confirmed
      awaitingDoctorReply -> confirmed
      confirmed           -> day1Reminder (restart)
      bookedDirectly      -> day1Reminder (restart)

    `confirmed` is reachable ONLY through a recorded doctor reply.
    """

    __tablename__ = "appointment_cycles"

    id: Mapped[int] = mapped_column(primary_key=True)
    elderly_profile_id: Mapped[int] = mapped_column(
        ForeignKey("elderly_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    schedule_id: Mapped[int | None] = mapped_column(
        ForeignKey("recurring_schedules.id", ondelete="SET NULL"), nullable=True
    )
    stage: Mapped[str] = mapped_column(String(30), nullable=False, default=STAGE_DAY1_REMINDER)
    consent: Mapped[str] = mapped_column(String(20), nullable=False, default=CONSENT_PENDING)
    request_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=REQUEST_NONE
    )
    target_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    day1_due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    day3_due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    doctor_reply_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    doctor_responded_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    elderly_answered_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, onupdate=utcnow
    )

    profile = relationship("ElderlyProfile", lazy="joined")
    events = relationship(
        "AppointmentEvent",
        back_populates="cycle",
        cascade="all, delete-orphan",
        order_by="AppointmentEvent.created_at",
        lazy="selectin",
    )


class AppointmentEvent(Base):
    """Append-only history entry for a cycle (audit trail)."""

    __tablename__ = "appointment_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    cycle_id: Mapped[int] = mapped_column(
        ForeignKey("appointment_cycles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    detail: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )

    cycle = relationship("AppointmentCycle", back_populates="events")
