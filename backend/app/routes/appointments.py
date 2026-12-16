"""Recurring-appointment endpoints: schedules, cycles and state transitions."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, user_can_access_profile
from ..models import AppointmentCycle, ElderlyProfile, RecurringSchedule, User
from ..schemas.appointments import (
    ActionResponse,
    AnswerRequest,
    CycleCreate,
    CycleDatesUpdate,
    CycleOut,
    DoctorReplyRequest,
    ScheduleIn,
    ScheduleOut,
    ScheduleUpdate,
)
from ..schemas.common import Message
from ..services import appointments as service

router = APIRouter(prefix="/api/v1/appointments", tags=["appointments"])


def _get_schedule_with_access(
    db: Session, user: User, schedule_id: int
) -> RecurringSchedule:
    schedule = service.get_schedule(db, schedule_id)
    _require_profile_access(db, user, schedule.elderly_profile_id)
    return schedule


def _get_cycle_with_access(
    db: Session, user: User, cycle_id: int
) -> AppointmentCycle:
    cycle = service.get_cycle(db, cycle_id)
    _require_profile_access(db, user, cycle.elderly_profile_id)
    return cycle


def _require_profile_access(db: Session, user: User, profile_id: int) -> None:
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


# ---------------------------------------------------------------------------
# Recurring schedules
# ---------------------------------------------------------------------------


@router.post(
    "/schedules",
    response_model=ScheduleOut,
    status_code=status.HTTP_201_CREATED,
)
def create_schedule(
    data: ScheduleIn,
    elderly_profile_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Store a recurring appointment schedule for an accessible profile."""
    _require_profile_access(db, user, elderly_profile_id)
    return service.create_schedule(db, elderly_profile_id, data)


@router.get("/schedules", response_model=list[ScheduleOut])
def list_schedules(
    elderly_profile_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_profile_access(db, user, elderly_profile_id)
    return service.list_schedules(db, elderly_profile_id)


@router.get("/schedules/{schedule_id}", response_model=ScheduleOut)
def get_schedule(
    schedule_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_schedule_with_access(db, user, schedule_id)


@router.put("/schedules/{schedule_id}", response_model=ScheduleOut)
def update_schedule(
    schedule_id: int,
    data: ScheduleUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    schedule = _get_schedule_with_access(db, user, schedule_id)
    return service.update_schedule(db, schedule, data)


# ---------------------------------------------------------------------------
# Cycles (state machine)
# ---------------------------------------------------------------------------


@router.post(
    "/cycles",
    response_model=CycleOut,
    status_code=status.HTTP_201_CREATED,
)
def create_cycle(
    data: CycleCreate,
    elderly_profile_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Start a new cycle at Day 1 — the booking reminder is due."""
    _require_profile_access(db, user, elderly_profile_id)
    cycle = service.create_cycle(db, elderly_profile_id, data)
    return cycle


@router.get("/cycles", response_model=list[CycleOut])
def list_cycles(
    elderly_profile_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve appointment history (newest first)."""
    _require_profile_access(db, user, elderly_profile_id)
    return service.list_cycles(db, elderly_profile_id)


@router.get("/cycles/{cycle_id}", response_model=CycleOut)
def get_cycle(
    cycle_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_cycle_with_access(db, user, cycle_id)


@router.put("/cycles/{cycle_id}/dates", response_model=CycleOut)
def update_cycle_dates(
    cycle_id: int,
    data: CycleDatesUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Store/update the appointment dates of a cycle."""
    cycle = _get_cycle_with_access(db, user, cycle_id)
    return service.update_cycle_dates(db, cycle, data)


@router.post("/cycles/{cycle_id}/day3-due", response_model=ActionResponse)
def day3_due(
    cycle_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Day 3: if still unbooked, the confirmation question becomes due."""
    cycle = _get_cycle_with_access(db, user, cycle_id)
    return service.mark_day3_due(db, cycle)


@router.post("/cycles/{cycle_id}/answer", response_model=ActionResponse)
def answer(
    cycle_id: int,
    data: AnswerRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Record Yes / No / no-answer from the elderly person."""
    cycle = _get_cycle_with_access(db, user, cycle_id)
    return service.record_answer(db, cycle, data.answer)


@router.post("/cycles/{cycle_id}/reask", response_model=ActionResponse)
def reask(
    cycle_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cycle = _get_cycle_with_access(db, user, cycle_id)
    return service.reask_question(db, cycle)


@router.post("/cycles/{cycle_id}/await-reply", response_model=ActionResponse)
def await_reply(
    cycle_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cycle = _get_cycle_with_access(db, user, cycle_id)
    return service.begin_awaiting_reply(db, cycle)


@router.post("/cycles/{cycle_id}/doctor-reply", response_model=ActionResponse)
def doctor_reply(
    cycle_id: int,
    data: DoctorReplyRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Record the doctor's reply — the only path to `confirmed`."""
    cycle = _get_cycle_with_access(db, user, cycle_id)
    return service.record_doctor_reply(db, cycle, data)


@router.post("/cycles/{cycle_id}/book-directly", response_model=ActionResponse)
def book_directly(
    cycle_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cycle = _get_cycle_with_access(db, user, cycle_id)
    return service.book_directly(db, cycle)


@router.post("/cycles/{cycle_id}/restart", response_model=ActionResponse)
def restart(
    cycle_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cycle = _get_cycle_with_access(db, user, cycle_id)
    return service.restart_cycle(db, cycle)


@router.post("/cycles/{cycle_id}/nudge", response_model=Message)
def nudge(
    cycle_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cycle = _get_cycle_with_access(db, user, cycle_id)
    result = service.nudge_family(db, cycle)
    return Message(detail=result.notification or "Nudge recorded")
