"""Recurring-appointment agent: schedules, cycles and state transitions.

Rules preserved from the locked feature spec:
  - Day 1: booking reminder becomes due.
  - Day 3: if still unbooked, the elderly person's confirmation is due.
  - Yes  -> consent recorded, request marked READY TO SEND.
  - No   -> refusal recorded, application layer told to send nothing.
  - Only a recorded doctor reply may confirm the visit.
  - No email is ever sent by this backend; no background scheduling exists.

Request status values (`request_status`):
  `none`          — no consent yet (or refused).
  `ready_to_send` — consent given; the prepared request is ready.
  `sent`          — RESERVED for a future email-provider integration: it may
                    only be set once a provider confirms successful delivery.
                    No endpoint in this phase can set it, so `ready_to_send`
                    is never mistaken for a dispatched email.
"""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import (
    AppointmentCycle,
    AppointmentEvent,
    RecurringSchedule,
)
from ..models.appointment import (
    CONSENT_NO,
    CONSENT_NO_RESPONSE,
    CONSENT_PENDING,
    CONSENT_YES,
    REQUEST_NONE,
    REQUEST_READY,
    STAGE_AWAITING_DOCTOR_REPLY,
    STAGE_BOOKED_DIRECTLY,
    STAGE_CONFIRMED,
    STAGE_DAY1_REMINDER,
    STAGE_DAY3_QUESTION,
    STAGE_ELDERLY_NO_RESPONSE,
    STAGE_REQUEST_DECLINED,
    STAGE_REQUEST_SENT,
)
from ..schemas.appointments import (
    ActionResponse,
    CycleCreate,
    CycleDatesUpdate,
    DoctorReplyRequest,
    ScheduleIn,
    ScheduleUpdate,
)

# Mirror of the frontend's VALID_TRANSITIONS table (src/data/cycleTransitions.ts).
# Anything not listed here is invalid and rejected with 409 Conflict.
VALID_TRANSITIONS: dict[str, set[str]] = {
    STAGE_DAY1_REMINDER: {STAGE_DAY3_QUESTION, STAGE_BOOKED_DIRECTLY},
    STAGE_DAY3_QUESTION: {
        STAGE_REQUEST_SENT,
        STAGE_REQUEST_DECLINED,
        STAGE_ELDERLY_NO_RESPONSE,
        STAGE_BOOKED_DIRECTLY,
    },
    STAGE_ELDERLY_NO_RESPONSE: {
        STAGE_DAY3_QUESTION,
        STAGE_REQUEST_SENT,
        STAGE_REQUEST_DECLINED,
        STAGE_BOOKED_DIRECTLY,
    },
    STAGE_REQUEST_DECLINED: {STAGE_DAY3_QUESTION, STAGE_BOOKED_DIRECTLY},
    STAGE_REQUEST_SENT: {STAGE_AWAITING_DOCTOR_REPLY, STAGE_CONFIRMED},
    STAGE_AWAITING_DOCTOR_REPLY: {STAGE_CONFIRMED},
    STAGE_CONFIRMED: {STAGE_DAY1_REMINDER},
    STAGE_BOOKED_DIRECTLY: {STAGE_DAY1_REMINDER},
}

# Stages from which a doctor reply may confirm the visit.
DOCTOR_REPLY_STAGES = {STAGE_REQUEST_SENT, STAGE_AWAITING_DOCTOR_REPLY}


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _add_event(db: Session, cycle: AppointmentCycle, event_type: str, detail: str) -> None:
    db.add(AppointmentEvent(cycle_id=cycle.id, event_type=event_type, detail=detail))


def _transition(
    db: Session, cycle: AppointmentCycle, target: str, event_type: str, detail: str
) -> None:
    allowed = VALID_TRANSITIONS.get(cycle.stage, set())
    if target not in allowed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Invalid transition: {cycle.stage} -> {target}",
        )
    cycle.stage = target
    _add_event(db, cycle, event_type, detail)


# ---------------------------------------------------------------------------
# Schedules
# ---------------------------------------------------------------------------


def create_schedule(
    db: Session, profile_id: int, data: ScheduleIn
) -> RecurringSchedule:
    schedule = RecurringSchedule(
        elderly_profile_id=profile_id,
        frequency=data.frequency,
        day_of_month=data.day_of_month,
        time=data.time,
        reason=data.reason,
    )
    db.add(schedule)
    db.commit()
    db.refresh(schedule)
    return schedule


def get_schedule(db: Session, schedule_id: int) -> RecurringSchedule:
    schedule = db.get(RecurringSchedule, schedule_id)
    if schedule is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Schedule not found"
        )
    return schedule


def list_schedules(db: Session, profile_id: int) -> list[RecurringSchedule]:
    return list(
        db.scalars(
            select(RecurringSchedule)
            .where(RecurringSchedule.elderly_profile_id == profile_id)
            .order_by(RecurringSchedule.id)
        )
    )


def update_schedule(
    db: Session, schedule: RecurringSchedule, data: ScheduleUpdate
) -> RecurringSchedule:
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(schedule, key, value)
    db.commit()
    db.refresh(schedule)
    return schedule


# ---------------------------------------------------------------------------
# Cycles
# ---------------------------------------------------------------------------


def create_cycle(
    db: Session, profile_id: int, data: CycleCreate
) -> AppointmentCycle:
    """Start a new cycle at Day 1 (the booking reminder is due)."""
    if data.schedule_id is not None:
        schedule = get_schedule(db, data.schedule_id)
        if schedule.elderly_profile_id != profile_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Schedule not found"
            )

    cycle = AppointmentCycle(
        elderly_profile_id=profile_id,
        schedule_id=data.schedule_id,
        stage=STAGE_DAY1_REMINDER,
        consent=CONSENT_PENDING,
        request_status=REQUEST_NONE,
        target_date=data.target_date,
        day1_due_date=data.day1_due_date,
        day3_due_date=data.day3_due_date,
    )
    db.add(cycle)
    db.flush()
    _add_event(
        db,
        cycle,
        "day1_due",
        "New cycle started: Day 1 booking reminder is due",
    )
    db.commit()
    db.refresh(cycle)
    return cycle


def get_cycle(db: Session, cycle_id: int) -> AppointmentCycle:
    cycle = db.get(AppointmentCycle, cycle_id)
    if cycle is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Appointment cycle not found"
        )
    return cycle


def list_cycles(db: Session, profile_id: int) -> list[AppointmentCycle]:
    return list(
        db.scalars(
            select(AppointmentCycle)
            .where(AppointmentCycle.elderly_profile_id == profile_id)
            .order_by(AppointmentCycle.id.desc())
        )
    )


def update_cycle_dates(
    db: Session, cycle: AppointmentCycle, data: CycleDatesUpdate
) -> AppointmentCycle:
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(cycle, key, value)
    db.commit()
    db.refresh(cycle)
    return cycle


# ---------------------------------------------------------------------------
# State-transition actions
# ---------------------------------------------------------------------------


def mark_day3_due(db: Session, cycle: AppointmentCycle) -> ActionResponse:
    """Day 3: if still unbooked, the confirmation question becomes due."""
    _transition(
        db,
        cycle,
        STAGE_DAY3_QUESTION,
        "day3_due",
        "Day 3 reached and still unbooked: elderly person's confirmation is now due",
    )
    db.commit()
    db.refresh(cycle)
    return ActionResponse(
        cycle=cycle,
        notification="Confirmation question is now due for the elderly person.",
    )


def record_answer(
    db: Session, cycle: AppointmentCycle, answer: str
) -> ActionResponse:
    """Record the elderly person's Yes / No / no-answer response."""
    if answer == "yes":
        if STAGE_REQUEST_SENT not in VALID_TRANSITIONS[cycle.stage]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Invalid transition: {cycle.stage} -> {STAGE_REQUEST_SENT}",
            )
        cycle.stage = STAGE_REQUEST_SENT
        cycle.consent = CONSENT_YES
        cycle.request_status = REQUEST_READY
        cycle.elderly_answered_at = _now()
        _add_event(
            db,
            cycle,
            "consent_yes",
            "Consent recorded. Appointment request is READY TO SEND "
            "(not sent, and NOT a confirmation)",
        )
        notification = (
            "Consent recorded. The appointment request is ready to send — "
            "a ready request is not a confirmation."
        )
    elif answer == "no":
        if STAGE_REQUEST_DECLINED not in VALID_TRANSITIONS[cycle.stage]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Invalid transition: {cycle.stage} -> {STAGE_REQUEST_DECLINED}",
            )
        cycle.stage = STAGE_REQUEST_DECLINED
        cycle.consent = CONSENT_NO
        cycle.request_status = REQUEST_NONE
        cycle.elderly_answered_at = _now()
        _add_event(
            db,
            cycle,
            "consent_no",
            "Refusal recorded: no appointment request should be sent",
        )
        notification = (
            "The elderly person declined. No appointment request should be sent."
        )
    elif answer == "no_response":
        if STAGE_ELDERLY_NO_RESPONSE not in VALID_TRANSITIONS[cycle.stage]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Invalid transition: {cycle.stage} -> {STAGE_ELDERLY_NO_RESPONSE}",
            )
        cycle.stage = STAGE_ELDERLY_NO_RESPONSE
        cycle.consent = CONSENT_NO_RESPONSE
        cycle.elderly_answered_at = _now()
        _add_event(
            db,
            cycle,
            "no_response",
            "No answer from the elderly person: question stays open",
        )
        notification = "No answer recorded — the question stays open."
    else:  # pragma: no cover - guarded by the Pydantic schema
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown answer"
        )

    db.commit()
    db.refresh(cycle)
    return ActionResponse(cycle=cycle, notification=notification)


def reask_question(db: Session, cycle: AppointmentCycle) -> ActionResponse:
    """Re-ask the confirmation question after no-answer or a refusal.

    Stricter than the bare stage table: a question can only be re-asked once
    it has actually been asked (Day 3 or later).
    """
    if cycle.stage not in {STAGE_ELDERLY_NO_RESPONSE, STAGE_REQUEST_DECLINED}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "A question can only be re-asked after no-answer or a refusal "
                f"(current stage: {cycle.stage})"
            ),
        )
    _transition(
        db,
        cycle,
        STAGE_DAY3_QUESTION,
        "question_reasked",
        "Confirmation question re-asked",
    )
    db.commit()
    db.refresh(cycle)
    return ActionResponse(cycle=cycle, notification="Confirmation question re-asked.")


def begin_awaiting_reply(db: Session, cycle: AppointmentCycle) -> ActionResponse:
    """Start tracking: waiting for the doctor's reply."""
    _transition(
        db,
        cycle,
        STAGE_AWAITING_DOCTOR_REPLY,
        "awaiting_doctor_reply",
        "Now waiting for the doctor's reply",
    )
    db.commit()
    db.refresh(cycle)
    return ActionResponse(
        cycle=cycle, notification="Waiting for the doctor's reply."
    )


def record_doctor_reply(
    db: Session, cycle: AppointmentCycle, data: DoctorReplyRequest
) -> ActionResponse:
    """Record the doctor's reply. This is the ONLY path to `confirmed`."""
    if cycle.stage not in DOCTOR_REPLY_STAGES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "A doctor reply can only confirm a request stage "
                f"(current stage: {cycle.stage})"
            ),
        )
    cycle.stage = STAGE_CONFIRMED
    cycle.doctor_reply_text = data.reply_text.strip()
    cycle.doctor_responded_at = _now()
    _add_event(
        db,
        cycle,
        "doctor_confirmed",
        f"Doctor's reply recorded: {cycle.doctor_reply_text}",
    )
    db.commit()
    db.refresh(cycle)
    return ActionResponse(
        cycle=cycle,
        notification="Doctor's reply recorded — the appointment is confirmed.",
    )


def book_directly(db: Session, cycle: AppointmentCycle) -> ActionResponse:
    """The family booked the visit directly (bypasses the request flow)."""
    _transition(
        db,
        cycle,
        STAGE_BOOKED_DIRECTLY,
        "booked_directly",
        "Visit booked directly by the family",
    )
    db.commit()
    db.refresh(cycle)
    return ActionResponse(cycle=cycle, notification="Visit recorded as booked directly.")


def restart_cycle(db: Session, cycle: AppointmentCycle) -> ActionResponse:
    """Start the next cycle from Day 1 after a confirmed/direct booking."""
    _transition(
        db,
        cycle,
        STAGE_DAY1_REMINDER,
        "cycle_restarted",
        "New cycle started after previous booking",
    )
    cycle.consent = CONSENT_PENDING
    cycle.request_status = REQUEST_NONE
    cycle.doctor_reply_text = None
    cycle.doctor_responded_at = None
    cycle.elderly_answered_at = None
    db.commit()
    db.refresh(cycle)
    return ActionResponse(cycle=cycle, notification="New cycle started at Day 1.")


def nudge_family(db: Session, cycle: AppointmentCycle) -> ActionResponse:
    """Record an in-app nudge for the family (no push/email is sent)."""
    if cycle.stage not in {STAGE_ELDERLY_NO_RESPONSE, STAGE_AWAITING_DOCTOR_REPLY}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Nudges are only available while waiting for an answer or a reply",
        )
    _add_event(
        db,
        cycle,
        "caregiver_nudged",
        "Family nudged in-app (no push notification or email is sent)",
    )
    db.commit()
    db.refresh(cycle)
    return ActionResponse(
        cycle=cycle, notification="Nudge recorded for the family (in-app only)."
    )
