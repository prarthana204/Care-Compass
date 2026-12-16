"""Daily checklist, task completion and daily report endpoints."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, user_can_access_profile
from ..models import DailyTask, ElderlyProfile, User
from ..schemas.common import Message
from ..schemas.routines import (
    ChecklistOut,
    CompletionActionOut,
    ReportAmendmentIn,
    ReportAmendmentOut,
    ReportOut,
    ReportSummaryOut,
    TaskIn,
    TaskOut,
    TaskUpdate,
)
from ..services import reports as report_service
from ..services import routines as service
from ..timezones import today_for_profile_owner

router = APIRouter(prefix="/api/v1/routines", tags=["routines"])


def _require_profile_access(
    db: Session, user: User, profile_id: int
) -> ElderlyProfile:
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


def _get_task_with_access(db: Session, user: User, task_id: int) -> DailyTask:
    task = db.get(DailyTask, task_id)
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Task not found"
        )
    _require_profile_access(db, user, task.elderly_profile_id)
    return task


def _task_out(task: DailyTask, completion=None) -> dict:
    return {
        "id": task.id,
        "elderly_profile_id": task.elderly_profile_id,
        "title": task.title,
        "time_label": task.time_label,
        "notes": task.notes,
        "minutes": task.minutes,
        "active": task.active,
        "completed": completion is not None,
        "completion": completion,
    }


# ---------------------------------------------------------------------------
# Tasks
# ---------------------------------------------------------------------------


@router.post("/tasks", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    data: TaskIn,
    elderly_profile_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a (recurring daily) task on an accessible profile's checklist."""
    _require_profile_access(db, user, elderly_profile_id)
    task = service.create_task(db, elderly_profile_id, data)
    return _task_out(task)


@router.get("/tasks", response_model=ChecklistOut)
def get_checklist(
    elderly_profile_id: int,
    day: date | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve the current day's checklist.

    When `day` is omitted, the date resolves through the elderly profile
    owner's local timezone (never the caller's).
    """
    profile = _require_profile_access(db, user, elderly_profile_id)
    target = day or today_for_profile_owner(profile)
    rows = service.get_checklist(db, elderly_profile_id, target)
    tasks = [_task_out(task, completion) for task, completion in rows]
    return {
        "date": target,
        "tasks": tasks,
        "completed_count": sum(1 for t in tasks if t["completed"]),
        "active_count": len(tasks),
    }


@router.patch("/tasks/{task_id}", response_model=TaskOut)
def update_task(
    task_id: int,
    data: TaskUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Edit a task (only provided fields change)."""
    task = _get_task_with_access(db, user, task_id)
    updated = service.update_task(db, task, data)
    completion = service.get_completion(
        db, updated.id, today_for_profile_owner(updated.profile)
    )
    return _task_out(updated, completion)


@router.delete(
    "/tasks/{task_id}",
    response_model=Message,
    status_code=status.HTTP_200_OK,
)
def delete_task(
    task_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a task; its completion records are removed with it."""
    task = _get_task_with_access(db, user, task_id)
    service.delete_task(db, task)
    return Message(detail="Task deleted")


# ---------------------------------------------------------------------------
# Completions
# ---------------------------------------------------------------------------


@router.post(
    "/tasks/{task_id}/completions",
    response_model=CompletionActionOut,
    status_code=status.HTTP_201_CREATED,
)
def complete_task(
    task_id: int,
    day: date | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    response: Response = None,
):
    """Mark a task complete for a date (self-reported; idempotent).

    Default date: the elderly profile owner's local day.
    """
    task = _get_task_with_access(db, user, task_id)
    target = day or today_for_profile_owner(task.profile)
    completion, created = service.complete_task(db, task, target, user)
    if not created and response is not None:
        response.status_code = status.HTTP_200_OK
    return {
        "task_id": task.id,
        "date": target,
        "completed": True,
        "completion": completion,
        "created": created,
        "undone": False,
    }


@router.delete("/tasks/{task_id}/completions", response_model=CompletionActionOut)
def undo_completion(
    task_id: int,
    day: date | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Undo a completion (removes the record for that date).

    Default date: the elderly profile owner's local day.
    """
    task = _get_task_with_access(db, user, task_id)
    target = day or today_for_profile_owner(task.profile)
    undone = service.undo_completion(db, task, target)
    return {
        "task_id": task.id,
        "date": target,
        "completed": False,
        "completion": None,
        "created": False,
        "undone": undone,
    }


# ---------------------------------------------------------------------------
# Daily reports
# ---------------------------------------------------------------------------


@router.get("/reports", response_model=list[ReportSummaryOut])
def list_reports(
    elderly_profile_id: int,
    start: date | None = None,
    end: date | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve previous daily reports (default: last 30 days ending the
    elderly profile owner's local today)."""
    profile = _require_profile_access(db, user, elderly_profile_id)
    if start is None or end is None:
        default_start, default_end = service.default_report_range(
            today_for_profile_owner(profile)
        )
        start = start or default_start
        end = end or default_end
    return service.list_reports(db, elderly_profile_id, start, end)


@router.post(
    "/reports/finalize",
    response_model=ReportOut,
    status_code=status.HTTP_201_CREATED,
)
def finalize_report(
    elderly_profile_id: int,
    day: date | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Freeze one day's report into an immutable snapshot.

    Explicit finalization — there is no background scheduler, so this is an
    authenticated action by the elderly profile's owner or a linked
    caregiver. `day` defaults to the elderly person's local today, in their
    timezone. Repeat finalization returns 409 (never a silent overwrite);
    corrections are recorded via the amendments endpoint.
    """
    profile = _require_profile_access(db, user, elderly_profile_id)
    target = day or today_for_profile_owner(profile)
    report_service.finalize_report(db, profile, target, user)
    return report_service.report_payload(db, profile, target)


@router.post(
    "/reports/{day}/amendments",
    response_model=ReportAmendmentOut,
    status_code=status.HTTP_201_CREATED,
)
def record_amendment(
    day: date,
    data: ReportAmendmentIn,
    elderly_profile_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Append a correction note to a finalized report's history.

    The frozen snapshot is never modified — the reason is stored as a
    separate, append-only history row next to it.
    """
    profile = _require_profile_access(db, user, elderly_profile_id)
    amendment = report_service.record_amendment(
        db, profile, day, user, data.reason
    )
    return {
        "id": amendment.id,
        "report_date": amendment.report_date,
        "reason": amendment.reason,
        "recorded_by": amendment.recorded_by.name
        if amendment.recorded_by is not None
        else None,
        "created_at": amendment.created_at,
    }


@router.get("/reports/{day}", response_model=ReportOut)
def get_report(
    day: date,
    elderly_profile_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Read one date's report.

    Finalized dates are served frozen from their immutable snapshot (task
    edits/deletions can never change them); other dates are provisional,
    generated from current records.
    """
    profile = _require_profile_access(db, user, elderly_profile_id)
    return report_service.report_payload(db, profile, day)
