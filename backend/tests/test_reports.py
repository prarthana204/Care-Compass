"""Tests: immutable finalized daily reports (snapshots), explicit
finalization authorization and the amendment correction history.

Guarantees pinned here:
- a finalized report never changes when tasks are edited, renamed,
  rescheduled, deactivated or deleted,
- a task created after a report date never appears in that report,
- a missed task stays in the report as not_reported,
- a self-reported completion is never labeled as independently verified,
- repeated finalization never overwrites the original snapshot,
- corrections are recorded separately without touching the snapshot.
"""

import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from helpers import create_task


def _finalize(client, headers, profile_id, day=None):
    url = f"/api/v1/routines/reports/finalize?elderly_profile_id={profile_id}"
    if day:
        url += f"&day={day}"
    return client.post(url, headers=headers)


def _report(client, headers, profile_id, day):
    return client.get(
        f"/api/v1/routines/reports/{day}?elderly_profile_id={profile_id}",
        headers=headers,
    )


def test_finalize_freezes_report_against_edits_and_deletion(client, family):
    """A finalized report is immutable: task edits and deletion never change it."""
    elder = family["elder_headers"]
    caregiver = family["caregiver_headers"]
    profile_id = family["profile"]["id"]

    walk = create_task(
        client,
        elder,
        profile_id,
        title="Morning walk",
        time_label="8:00 AM",
        notes="Park loop",
    )
    stretch = create_task(
        client, elder, profile_id, title="Evening stretch", time_label="7:00 PM"
    )
    # The caregiver reports the walk (provenance must be preserved)
    assert (
        client.post(
            f"/api/v1/routines/tasks/{walk['id']}/completions", headers=caregiver
        ).status_code
        == 201
    )

    today = datetime.now(timezone.utc).date().isoformat()
    response = _finalize(client, elder, profile_id)
    assert response.status_code == 201, response.text
    frozen = response.json()
    assert frozen["finalized"] is True
    assert frozen["date"] == today
    assert frozen["finalized_by"] == "Asha Devi"
    assert frozen["finalized_at"] is not None
    assert frozen["schema_version"] == 1
    assert re.fullmatch(r"[0-9a-f]{64}", frozen["content_hash"])
    original_hash = frozen["content_hash"]

    assert frozen["summary"] == {
        "total": 2,
        "completed": 1,
        "missing": 1,
        "self_reported": 1,
        "verified": 0,  # self-reported is never claimed as verified
    }
    rows = {r["title"]: r for r in frozen["rows"]}
    assert rows["Morning walk"]["status"] == "self_reported"
    assert rows["Morning walk"]["reported_by"] == "Ravi Kumar"
    assert rows["Morning walk"]["reported_by_user_id"] == family["caregiver"]["id"]
    assert rows["Morning walk"]["reported_at"] is not None
    assert rows["Morning walk"]["notes"] == "Park loop"
    assert rows["Evening stretch"]["status"] == "not_reported"
    assert rows["Evening stretch"]["reported_at"] is None

    # Now damage the live records: rename, reschedule, deactivate, delete
    assert (
        client.patch(
            f"/api/v1/routines/tasks/{walk['id']}",
            headers=elder,
            json={"title": "Renamed walk", "time_label": "9:00 AM"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/routines/tasks/{stretch['id']}",
            headers=elder,
            json={"active": False},
        ).status_code
        == 200
    )
    late = create_task(
        client, elder, profile_id, title="Brand new task", time_label="6:00 AM"
    )
    assert late["id"]  # created after finalization

    response = _report(client, elder, profile_id, today)
    assert response.status_code == 200
    after_edit = response.json()
    assert after_edit["finalized"] is True
    assert after_edit["content_hash"] == original_hash  # byte-identical payload
    titles = [r["title"] for r in after_edit["rows"]]
    assert titles == ["Morning walk", "Evening stretch"]  # original titles kept
    assert "Brand new task" not in titles
    assert after_edit["summary"] == frozen["summary"]

    # Deleting the task entirely must not remove the historical entry
    assert (
        client.delete(f"/api/v1/routines/tasks/{walk['id']}", headers=elder).status_code
        == 200
    )
    response = _report(client, elder, profile_id, today)
    after_delete = response.json()
    assert after_delete["content_hash"] == original_hash
    kept = {r["title"]: r for r in after_delete["rows"]}
    assert "Morning walk" in kept
    assert kept["Morning walk"]["status"] == "self_reported"
    assert kept["Morning walk"]["reported_by"] == "Ravi Kumar"
    assert kept["Morning walk"]["reported_at"] == frozen["rows"][0]["reported_at"] or (
        kept["Morning walk"]["reported_at"] is not None
    )
    assert after_delete["summary"]["completed"] == 1
    assert after_delete["summary"]["verified"] == 0


def test_missed_task_stays_not_reported_in_snapshot(client, family):
    """A task scheduled but never completed remains in the frozen report."""
    elder = family["elder_headers"]
    profile_id = family["profile"]["id"]
    create_task(client, elder, profile_id, title="Medicine", time_label="8:00 AM")

    today = datetime.now(timezone.utc).date().isoformat()
    response = _finalize(client, elder, profile_id)
    assert response.status_code == 201, response.text
    report = response.json()
    assert report["summary"] == {
        "total": 1,
        "completed": 0,
        "missing": 1,
        "self_reported": 0,
        "verified": 0,
    }
    row = report["rows"][0]
    assert row["title"] == "Medicine"
    assert row["status"] == "not_reported"
    assert row["reported_at"] is None
    assert row["reported_by"] is None


def test_task_created_after_report_date_never_appears(client, family):
    """Tasks created after a report date are excluded from that report,
    and late records never alter a finalized one."""
    elder = family["elder_headers"]
    profile_id = family["profile"]["id"]
    past = "2026-10-20"

    create_task(client, elder, profile_id, title="Medicine", time_label="8:00 AM")

    # Provisional: the task did not exist on 2026-10-20, so it is not there
    response = _report(client, elder, profile_id, past)
    assert response.status_code == 200
    assert response.json()["finalized"] is False
    assert response.json()["rows"] == []
    assert response.json()["summary"]["total"] == 0

    # Finalized: the frozen snapshot also contains nothing for that date
    response = _finalize(client, elder, profile_id, day=past)
    assert response.status_code == 201, response.text
    assert response.json()["rows"] == []
    assert response.json()["summary"]["total"] == 0

    # A backdated completion arrives afterwards — the frozen report is untouched
    tasks = client.get(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}", headers=elder
    ).json()["tasks"]
    assert (
        client.post(
            f"/api/v1/routines/tasks/{tasks[0]['id']}/completions?day={past}",
            headers=elder,
        ).status_code
        == 201
    )
    response = _report(client, elder, profile_id, past)
    after = response.json()
    assert after["finalized"] is True
    assert after["rows"] == []
    assert after["summary"]["completed"] == 0


def test_finalize_uses_elders_local_timezone(client, family):
    """Finalization without a date freezes the elderly person's local day."""
    elder = family["elder_headers"]
    caregiver = family["caregiver_headers"]
    profile_id = family["profile"]["id"]

    response = client.put(
        f"/api/v1/profiles/elderly/{profile_id}",
        headers=elder,
        json={"timezone": "Asia/Kolkata"},
    )
    assert response.status_code == 200

    ist_today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    # A linked caregiver (authorized) may finalize
    response = _finalize(client, caregiver, profile_id)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["date"] == ist_today.isoformat()
    assert body["timezone"] == "Asia/Kolkata"
    assert body["finalized"] is True

    response = _report(client, elder, profile_id, ist_today.isoformat())
    assert response.status_code == 200
    assert response.json()["finalized"] is True
    assert response.json()["timezone"] == "Asia/Kolkata"


def test_repeated_finalize_conflicts_without_overwrite(client, family):
    """Re-finalizing returns 409 and never silently overwrites the snapshot."""
    elder = family["elder_headers"]
    profile_id = family["profile"]["id"]
    task = create_task(
        client, elder, profile_id, title="Morning walk", time_label="8:00 AM"
    )
    today = datetime.now(timezone.utc).date().isoformat()

    first = _finalize(client, elder, profile_id)
    assert first.status_code == 201, first.text
    original_hash = first.json()["content_hash"]

    # Change the live records, then try to finalize again
    client.patch(
        f"/api/v1/routines/tasks/{task['id']}",
        headers=elder,
        json={"title": "Changed title"},
    )
    second = _finalize(client, elder, profile_id)
    assert second.status_code == 409
    assert "immutable" in second.json()["detail"]
    third = _finalize(client, elder, profile_id, day=today)
    assert third.status_code == 409

    # The original snapshot is exactly as it was
    report = _report(client, elder, profile_id, today).json()
    assert report["content_hash"] == original_hash
    assert report["rows"][0]["title"] == "Morning walk"
    assert report["amendments"] == []


def test_finalize_requires_owner_or_linked_caregiver(client, family, stranger):
    profile_id = family["profile"]["id"]

    # Unauthenticated
    assert (
        _finalize(client, {}, profile_id).status_code == 401
    )

    # Unrelated family (elder and their caregiver)
    assert _finalize(client, stranger["elder_headers"], profile_id).status_code == 403
    assert (
        _finalize(client, stranger["caregiver_headers"], profile_id).status_code == 403
    )

    # Owner and linked caregiver are allowed
    assert _finalize(client, family["elder_headers"], profile_id).status_code == 201
    other_day = (datetime.now(timezone.utc).date() - timedelta(days=1)).isoformat()
    assert (
        _finalize(client, family["caregiver_headers"], profile_id, day=other_day).status_code
        == 201
    )


def test_finalize_future_local_date_rejected(client, family):
    elder = family["elder_headers"]
    profile_id = family["profile"]["id"]
    tomorrow = (datetime.now(timezone.utc).date() + timedelta(days=1)).isoformat()
    response = _finalize(client, elder, profile_id, day=tomorrow)
    assert response.status_code == 422
    assert "future" in response.json()["detail"]


def test_amendment_history_preserves_original_snapshot(client, family):
    """Corrections are appended to a separate history; the frozen report
    itself never changes."""
    elder = family["elder_headers"]
    profile_id = family["profile"]["id"]
    create_task(client, elder, profile_id, title="Morning walk", time_label="8:00 AM")
    today = datetime.now(timezone.utc).date().isoformat()

    first = _finalize(client, elder, profile_id)
    assert first.status_code == 201
    original_hash = first.json()["content_hash"]

    # Record a correction note
    response = client.post(
        f"/api/v1/routines/reports/{today}/amendments?elderly_profile_id={profile_id}",
        headers=elder,
        json={"reason": "Walk was completed at 8:05 but recorded late"},
    )
    assert response.status_code == 201, response.text
    amendment = response.json()
    assert amendment["report_date"] == today
    assert amendment["recorded_by"] == "Asha Devi"
    assert amendment["created_at"] is not None

    # The snapshot is byte-identical; the history is appended next to it
    report = _report(client, elder, profile_id, today).json()
    assert report["content_hash"] == original_hash
    assert report["rows"][0]["title"] == "Morning walk"
    assert report["summary"]["completed"] == 0  # untouched by the amendment
    assert len(report["amendments"]) == 1
    assert report["amendments"][0]["reason"] == (
        "Walk was completed at 8:05 but recorded late"
    )

    # Append-only: a second correction joins the history
    response = client.post(
        f"/api/v1/routines/reports/{today}/amendments?elderly_profile_id={profile_id}",
        headers=elder,
        json={"reason": "Verified with the caregiver by phone"},
    )
    assert response.status_code == 201
    report = _report(client, elder, profile_id, today).json()
    assert len(report["amendments"]) == 2
    assert [a["reason"] for a in report["amendments"]][0].startswith("Walk was")
    assert report["content_hash"] == original_hash  # still never overwritten

    # Amendments do not unlock re-finalization
    assert _finalize(client, elder, profile_id).status_code == 409


def test_amendment_requires_finalized_report(client, family, stranger):
    elder = family["elder_headers"]
    profile_id = family["profile"]["id"]
    today = datetime.now(timezone.utc).date().isoformat()
    url = (
        f"/api/v1/routines/reports/{today}/amendments"
        f"?elderly_profile_id={profile_id}"
    )

    # Not finalized yet -> conflict, nothing to correct
    response = client.post(url, headers=elder, json={"reason": "too early"})
    assert response.status_code == 409

    assert _finalize(client, elder, profile_id).status_code == 201

    # Unauthenticated / unauthorized
    assert client.post(url, json={"reason": "x"}).status_code == 401
    assert (
        client.post(
            url, headers=stranger["elder_headers"], json={"reason": "x"}
        ).status_code
        == 403
    )
    assert (
        client.post(
            url, headers=stranger["caregiver_headers"], json={"reason": "x"}
        ).status_code
        == 403
    )
    # Empty reason is rejected
    assert (
        client.post(url, headers=elder, json={"reason": ""}).status_code == 422
    )


def test_finalized_list_entry_uses_frozen_summary(client, family):
    """The reports list shows a finalized date's frozen counts even after
    the live records change."""
    elder = family["elder_headers"]
    profile_id = family["profile"]["id"]
    task = create_task(
        client, elder, profile_id, title="Medicine", time_label="8:00 AM"
    )
    past = "2026-10-20"
    client.post(
        f"/api/v1/routines/tasks/{task['id']}/completions?day={past}", headers=elder
    )

    assert _finalize(client, elder, profile_id, day=past).status_code == 201

    # Undo the live completion after finalization
    assert (
        client.delete(
            f"/api/v1/routines/tasks/{task['id']}/completions?day={past}",
            headers=elder,
        ).status_code
        == 200
    )

    # The frozen report still counts the completed task
    report = _report(client, elder, profile_id, past).json()
    assert report["finalized"] is True
    assert report["summary"]["completed"] == 1
    assert report["rows"][0]["status"] == "self_reported"

    # ...and the list entry carries the frozen summary, marked finalized
    response = client.get(
        f"/api/v1/routines/reports?elderly_profile_id={profile_id}"
        "&start=2026-10-01&end=2026-12-31",
        headers=elder,
    )
    assert response.status_code == 200
    entry = [e for e in response.json() if e["date"] == past][0]
    assert entry["finalized"] is True
    assert entry["completed"] == 1  # frozen, not the live 0


def test_snapshot_payload_contains_required_content(client, family):
    """Structural check of everything a snapshot must preserve."""
    elder = family["elder_headers"]
    profile_id = family["profile"]["id"]
    task = create_task(
        client,
        elder,
        profile_id,
        title="Blood pressure",
        time_label="9:00 AM",
        notes="Seated, rest 5 minutes",
    )
    client.post(f"/api/v1/routines/tasks/{task['id']}/completions", headers=elder)

    today = datetime.now(timezone.utc).date().isoformat()
    body = _finalize(client, elder, profile_id).json()

    # Report-level content
    for key in (
        "date",
        "timezone",
        "generated_at",
        "finalized_at",
        "schema_version",
        "content_hash",
        "summary",
        "rows",
        "finalized",
        "finalized_by",
        "amendments",
    ):
        assert key in body, key
    assert body["date"] == today
    assert body["timezone"] == "UTC"  # default for this fixture's users
    assert body["schema_version"] == 1
    assert re.fullmatch(r"[0-9a-f]{64}", body["content_hash"])

    # Summary counts
    assert set(body["summary"]) == {
        "total",
        "completed",
        "missing",
        "self_reported",
        "verified",
    }
    assert body["summary"]["verified"] == 0  # never claim verification
    assert body["summary"]["self_reported"] == body["summary"]["completed"]

    # Row content
    row = body["rows"][0]
    for key in (
        "task_id",
        "title",
        "time_label",
        "notes",
        "status",
        "reported_at",
        "reported_by",
        "reported_by_user_id",
    ):
        assert key in row, key
    assert row["title"] == "Blood pressure"
    assert row["time_label"] == "9:00 AM"
    assert row["notes"] == "Seated, rest 5 minutes"
    assert row["status"] == "self_reported"
    assert row["reported_by"] == "Asha Devi"
    assert row["reported_by_user_id"] == family["elder"]["id"]
    assert row["reported_at"] is not None
