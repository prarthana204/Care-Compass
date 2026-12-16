"""Immutable daily report snapshots: explicit finalization + corrections.

There is no background scheduler in this project, so a report is finalized
by an explicit authenticated action (owner or linked caregiver). Until then
the report is *provisional* and generated from current records. Once
finalized, the payload is frozen forever and every read of that date is
served from the snapshot — task edits, renames, deactivations and deletions
can never change it.

Repeated finalization returns 409 (the snapshot is never silently
overwritten); corrections are appended to `daily_report_amendments` while
the original snapshot stays untouched.

Snapshots and amendments are insert-only: no code path updates or deletes
them, and every write is a single transaction so a snapshot is never
partially written.
"""

import hashlib
import json
import re
from datetime import date, datetime

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models import (
    DailyReportAmendment,
    DailyReportSnapshot,
    ElderlyProfile,
    User,
)
from ..models.base import utcnow
from ..models.report import REPORT_SCHEMA_VERSION
from ..timezones import local_today
from . import routines as routine_service

_HASH_RE = re.compile(r"^[0-9a-f]{64}$")


def get_snapshot(
    db: Session, profile_id: int, day: date
) -> DailyReportSnapshot | None:
    """The frozen snapshot of a date, if it has been finalized."""
    return db.scalar(
        select(DailyReportSnapshot).where(
            DailyReportSnapshot.elderly_profile_id == profile_id,
            DailyReportSnapshot.report_date == day,
        )
    )


def _jsonable(value):
    """Recursively convert dates/datetimes to ISO strings for JSON storage."""
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    if isinstance(value, dict):
        return {key: _jsonable(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_jsonable(item) for item in value]
    return value


def _canonical_hash(payload: dict) -> str:
    """sha256 of the canonical JSON of the payload (sorted keys)."""
    blob = json.dumps(
        payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False
    )
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def _amendment_out(amendment: DailyReportAmendment) -> dict:
    return {
        "id": amendment.id,
        "report_date": amendment.report_date,
        "reason": amendment.reason,
        "recorded_by": amendment.recorded_by.name
        if amendment.recorded_by is not None
        else None,
        "created_at": amendment.created_at,
    }


def amendments_for(
    db: Session, profile_id: int, day: date
) -> list[dict]:
    rows = db.scalars(
        select(DailyReportAmendment)
        .where(
            DailyReportAmendment.elderly_profile_id == profile_id,
            DailyReportAmendment.report_date == day,
        )
        .order_by(DailyReportAmendment.created_at, DailyReportAmendment.id)
    )
    return [_amendment_out(row) for row in rows]


def finalize_report(
    db: Session, profile: ElderlyProfile, day: date, user: User
) -> DailyReportSnapshot:
    """Freeze one local day's report into an immutable snapshot.

    - `day` defaults to the elderly person's local today (callers resolve
      that); the snapshot stores the IANA timezone the date was read in.
    - Rejects future local dates (422) and repeat finalization (409).
    - A single commit writes the whole snapshot (transactional).
    """
    tz_name = profile.user.timezone
    if day > local_today(tz_name):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Cannot finalize a report for a future local date",
        )
    if get_snapshot(db, profile.id, day) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "This report is already finalized and immutable; record a "
                "correction via POST /api/v1/routines/reports/"
                "{day}/amendments"
            ),
        )

    report = routine_service.generate_report(db, profile, day)
    finalized_at = utcnow()
    payload = _jsonable(report)
    payload["finalized_at"] = finalized_at.isoformat()
    payload["schema_version"] = REPORT_SCHEMA_VERSION

    snapshot = DailyReportSnapshot(
        elderly_profile_id=profile.id,
        report_date=day,
        timezone=tz_name,
        payload=payload,
        content_hash=_canonical_hash(payload),
        schema_version=REPORT_SCHEMA_VERSION,
        generated_at=report["generated_at"],
        finalized_at=finalized_at,
        finalized_by_user_id=user.id,
    )
    db.add(snapshot)
    try:
        db.commit()  # one transaction — never a partial snapshot
    except IntegrityError:
        db.rollback()  # unique (profile, date) lost a race — do not overwrite
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This report was finalized by a concurrent request",
        )
    db.refresh(snapshot)
    return snapshot


def record_amendment(
    db: Session,
    profile: ElderlyProfile,
    day: date,
    user: User,
    reason: str,
) -> DailyReportAmendment:
    """Append a correction note to a finalized report's history.

    The original snapshot is never modified; only a new history row is
    written (single transaction).
    """
    snapshot = get_snapshot(db, profile.id, day)
    if snapshot is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "This report is not finalized yet — only finalized reports "
                "have an immutable snapshot to correct"
            ),
        )
    amendment = DailyReportAmendment(
        elderly_profile_id=profile.id,
        report_date=day,
        snapshot_id=snapshot.id,
        reason=reason.strip(),
        recorded_by_user_id=user.id,
    )
    db.add(amendment)
    db.commit()
    db.refresh(amendment)
    return amendment


def report_payload(db: Session, profile: ElderlyProfile, day: date) -> dict:
    """Response body for one date: the frozen snapshot when finalized,
    otherwise a provisional report generated from current records."""
    snapshot = get_snapshot(db, profile.id, day)
    if snapshot is None:
        body = _jsonable(routine_service.generate_report(db, profile, day))
        body.update(
            finalized=False,
            finalized_at=None,
            finalized_by=None,
            schema_version=None,
            content_hash=None,
            amendments=[],
        )
        return body

    body = dict(snapshot.payload)
    body.update(
        finalized=True,
        finalized_at=snapshot.finalized_at,
        finalized_by=snapshot.finalized_by.name
        if snapshot.finalized_by is not None
        else None,
        schema_version=snapshot.schema_version,
        content_hash=snapshot.content_hash,
        amendments=amendments_for(db, profile.id, day),
    )
    return body


def is_valid_content_hash(content_hash: str) -> bool:
    """True for a well-formed snapshot fingerprint (sha256 hex)."""
    return bool(_HASH_RE.match(content_hash or ""))
