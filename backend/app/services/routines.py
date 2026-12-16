"""Daily checklist tasks, completion records and daily report generation.

Reports are generated from the persisted day's task records and always
distinguish self-reported completions from independently verified ones.
This phase only ever records `self_reported` — nothing claims verification.
"""

import re
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import DailyReportSnapshot, DailyTask, ElderlyProfile, TaskCompletion, User
from ..models.routine import VERIFICATION_SELF_REPORTED
from ..schemas.routines import TaskIn, TaskUpdate
from ..timezones import local_day_end_utc

# Mirror of the frontend's time parsing (TaskManagerPage).
_TIME_RE = re.compile(r"^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$")


def parse_minutes(time_label: str) -> int:
    """Parse '10:30' / '8:30 AM' into minutes from midnight (0 when invalid)."""
    match = _TIME_RE.match(time_label.strip())
    if not match:
        return 0
    hour, minute = int(match.group(1)), int(match.group(2))
    meridiem = (match.group(3) or "").upper()
    if meridiem == "PM" and hour != 12:
        hour += 12
    elif meridiem == "AM" and hour == 12:
        hour = 0
    return hour * 60 + minute


def _get_owned_task(db: Session, task_id: int, profile_id: int) -> DailyTask:
    task = db.get(DailyTask, task_id)
    if task is None or task.elderly_profile_id != profile_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Task not found"
        )
    return task


def create_task(db: Session, profile_id: int, data: TaskIn) -> DailyTask:
    minutes = data.minutes if data.minutes is not None else parse_minutes(data.time_label)
    task = DailyTask(
        elderly_profile_id=profile_id,
        title=data.title.strip(),
        time_label=data.time_label,
        notes=data.notes,
        minutes=minutes,
        active=data.active,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


def update_task(
    db: Session, task: DailyTask, data: TaskUpdate
) -> DailyTask:
    fields = data.model_dump(exclude_unset=True)
    if "minutes" not in fields and "time_label" in fields:
        fields["minutes"] = parse_minutes(fields["time_label"])
    for key, value in fields.items():
        setattr(task, key, value)
    db.commit()
    db.refresh(task)
    return task


def delete_task(db: Session, task: DailyTask) -> None:
    """Hard-delete a task; its completion records go with it (cascade)."""
    db.delete(task)
    db.commit()


def get_checklist(
    db: Session, profile_id: int, day: date
) -> list[tuple[DailyTask, TaskCompletion | None]]:
    """Active tasks of the day sorted by minutes, with their completion."""
    tasks = list(
        db.scalars(
            select(DailyTask)
            .where(
                DailyTask.elderly_profile_id == profile_id,
                DailyTask.active.is_(True),
            )
            .order_by(DailyTask.minutes, DailyTask.id)
        )
    )
    completions = {
        c.task_id: c
        for c in db.scalars(
            select(TaskCompletion).where(
                TaskCompletion.completed_date == day,
                TaskCompletion.task_id.in_([t.id for t in tasks] or [-1]),
            )
        )
    }
    return [(task, completions.get(task.id)) for task in tasks]


def get_completion(
    db: Session, task_id: int, day: date
) -> TaskCompletion | None:
    """Return the completion record of a task on a date, if any."""
    return db.scalar(
        select(TaskCompletion).where(
            TaskCompletion.task_id == task_id,
            TaskCompletion.completed_date == day,
        )
    )


def complete_task(
    db: Session, task: DailyTask, day: date, user: User
) -> tuple[TaskCompletion, bool]:
    """Mark a task complete for a date (idempotent).

    Returns (completion, created). The record is self-reported by `user`.
    """
    existing = db.scalar(
        select(TaskCompletion).where(
            TaskCompletion.task_id == task.id,
            TaskCompletion.completed_date == day,
        )
    )
    if existing is not None:
        return existing, False

    completion = TaskCompletion(
        task_id=task.id,
        completed_date=day,
        reported_by_user_id=user.id,
        verification_status=VERIFICATION_SELF_REPORTED,
    )
    db.add(completion)
    db.commit()
    db.refresh(completion)
    return completion, True


def undo_completion(db: Session, task: DailyTask, day: date) -> bool:
    """Remove the completion record for a date. Returns True if one existed."""
    existing = db.scalar(
        select(TaskCompletion).where(
            TaskCompletion.task_id == task.id,
            TaskCompletion.completed_date == day,
        )
    )
    if existing is None:
        return False
    db.delete(existing)
    db.commit()
    return True


# ---------------------------------------------------------------------------
# Daily reports
# ---------------------------------------------------------------------------


def _report_row(
    task: DailyTask, completion: TaskCompletion | None
) -> dict:
    return {
        "task_id": task.id,
        "title": task.title,
        "time_label": task.time_label,
        "notes": task.notes,
        "status": completion.verification_status if completion else "not_reported",
        "reported_at": completion.reported_at if completion else None,
        "reported_by": completion.reported_by.name
        if completion and completion.reported_by is not None
        else None,
        "reported_by_user_id": completion.reported_by_user_id
        if completion
        else None,
    }


def generate_report(db: Session, profile: ElderlyProfile, day: date) -> dict:
    """Build the provisional daily report from the day's persisted records.

    Rows cover every task that existed on that local date (active at the
    time of reading) plus any task with a completion recorded on that date.
    A task created after the local end of the report's date did not exist
    that day and never appears in the report. Statuses: `self_reported`,
    `verified` (never produced by this phase) or `not_reported`.

    This report is provisional: it reflects the current task records and
    only becomes immutable once finalized (see services/reports.py).
    """
    tz_name = profile.user.timezone
    created_cutoff = local_day_end_utc(day, tz_name)
    active = list(
        db.scalars(
            select(DailyTask)
            .where(
                DailyTask.elderly_profile_id == profile.id,
                DailyTask.active.is_(True),
                DailyTask.created_at <= created_cutoff,
            )
            .order_by(DailyTask.minutes, DailyTask.id)
        )
    )
    completions = list(
        db.scalars(
            select(TaskCompletion)
            .join(DailyTask, TaskCompletion.task_id == DailyTask.id)
            .where(
                DailyTask.elderly_profile_id == profile.id,
                TaskCompletion.completed_date == day,
            )
        )
    )
    completion_by_task = {c.task_id: c for c in completions}

    tasks_by_id = {t.id: t for t in active}
    for c in completions:  # recorded completions are kept even if the task
        # was deactivated or created later through explicit backdating —
        # real recorded history must not vanish from a report.
        if c.task_id not in tasks_by_id:
            task = db.get(DailyTask, c.task_id)
            if task is not None:
                tasks_by_id[c.task_id] = task

    ordered = sorted(
        tasks_by_id.values(), key=lambda t: (t.minutes, t.id)
    )
    rows = [_report_row(t, completion_by_task.get(t.id)) for t in ordered]

    completed = sum(1 for r in rows if r["status"] != "not_reported")
    self_reported = sum(1 for r in rows if r["status"] == VERIFICATION_SELF_REPORTED)
    verified = sum(1 for r in rows if r["status"] == "verified")
    return {
        "date": day,
        "timezone": tz_name,
        "generated_at": datetime.now(timezone.utc).replace(tzinfo=None),
        "summary": {
            "total": len(rows),
            "completed": completed,
            "missing": len(rows) - completed,
            "self_reported": self_reported,
            "verified": verified,
        },
        "rows": rows,
    }


def list_reports(
    db: Session, profile_id: int, start: date, end: date
) -> list[dict]:
    """Summaries for every date with completion activity in [start, end].

    Finalized dates report their FROZEN snapshot summary (never the live
    records) and are marked `finalized: true`.
    """
    rows = db.execute(
        select(
            TaskCompletion.completed_date,
            func.count(TaskCompletion.id),
        )
        .join(DailyTask, TaskCompletion.task_id == DailyTask.id)
        .where(
            DailyTask.elderly_profile_id == profile_id,
            TaskCompletion.completed_date.between(start, end),
        )
        .group_by(TaskCompletion.completed_date)
    ).all()
    snapshots = list(
        db.scalars(
            select(DailyReportSnapshot).where(
                DailyReportSnapshot.elderly_profile_id == profile_id,
                DailyReportSnapshot.report_date.between(start, end),
            )
        )
    )
    active_total = db.scalar(
        select(func.count(DailyTask.id)).where(
            DailyTask.elderly_profile_id == profile_id,
            DailyTask.active.is_(True),
        )
    )

    merged: dict[date, dict] = {}
    for snapshot in snapshots:
        frozen = snapshot.payload.get("summary", {})
        merged[snapshot.report_date] = {
            "date": snapshot.report_date,
            "completed": int(frozen.get("completed", 0)),
            "total": int(frozen.get("total", 0)),
            "finalized": True,
        }
    for day, completed in rows:
        if day in merged:
            continue  # finalized dates keep their frozen summary
        merged[day] = {
            "date": day,
            "completed": int(completed),
            "total": int(active_total or 0),
            "finalized": False,
        }
    return sorted(merged.values(), key=lambda entry: entry["date"], reverse=True)


def default_report_range(today: date) -> tuple[date, date]:
    """Last 30 days ending `today` (the elderly person's local day)."""
    return today - timedelta(days=29), today
