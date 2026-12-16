"""Tests: daily tasks (create/edit/delete), completion + undo, daily reports."""

from datetime import datetime, timedelta, timezone

from helpers import create_task


def _utc_today() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def test_create_task_computes_minutes(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]

    task = create_task(
        client,
        headers,
        profile_id,
        title="Morning walk",
        time_label="8:30 AM",
        notes="Around the garden",
    )
    assert task["minutes"] == 510  # 8:30 AM parsed
    assert task["active"] is True

    # Explicit minutes win over parsing
    task2 = create_task(
        client, headers, profile_id, title="Stretching", time_label="10:30", minutes=60
    )
    assert task2["minutes"] == 60


def test_task_validation_errors(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    response = client.post(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}",
        headers=headers,
        json={"title": ""},
    )
    assert response.status_code == 422

    response = client.post(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}",
        headers=headers,
        json={"title": "Walk", "minutes": -5},
    )
    assert response.status_code == 422


def test_edit_task(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    task = create_task(
        client, headers, profile_id, title="Morning walk", time_label="8:30 AM", notes="Keep it slow"
    )

    response = client.patch(
        f"/api/v1/routines/tasks/{task['id']}",
        headers=headers,
        json={"title": "Evening walk", "time_label": "6:00 PM"},
    )
    assert response.status_code == 200
    updated = response.json()
    assert updated["title"] == "Evening walk"
    assert updated["minutes"] == 1080  # recomputed from the new time label
    assert updated["notes"] == "Keep it slow"  # untouched fields stay
    assert updated["time_label"] == "6:00 PM"


def test_delete_task(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    task = create_task(client, headers, profile_id, title="Temp task", time_label="9:00 AM")

    response = client.delete(f"/api/v1/routines/tasks/{task['id']}", headers=headers)
    assert response.status_code == 200

    response = client.get(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}", headers=headers
    )
    assert response.json()["tasks"] == []
    # Deleting again is a 404
    assert (
        client.delete(f"/api/v1/routines/tasks/{task['id']}", headers=headers).status_code
        == 404
    )


def test_checklist_sorted_by_minutes(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    create_task(client, headers, profile_id, title="B walk", time_label="10:00")
    create_task(client, headers, profile_id, title="A walk", time_label="8:00")

    response = client.get(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}",
        headers=headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["date"] == _utc_today()  # default: elder's local day (UTC by default)
    assert [t["title"] for t in body["tasks"]] == ["A walk", "B walk"]
    assert body["active_count"] == 2
    assert body["completed_count"] == 0

    # A specific date can be requested (no completions on that date)
    response = client.get(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}&day=2026-10-20",
        headers=headers,
    )
    assert response.json()["date"] == "2026-10-20"


def test_complete_and_undo(client, family):
    headers = family["elder_headers"]  # elderly reports her own completion
    profile_id = family["profile"]["id"]
    task = create_task(client, headers, profile_id, title="Medicine", time_label="8:00 AM")

    # Mark complete (self-reported)
    response = client.post(
        f"/api/v1/routines/tasks/{task['id']}/completions", headers=headers
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["created"] is True
    assert body["completed"] is True
    assert body["completion"]["verification_status"] == "self_reported"
    assert body["completion"]["reported_at"] is not None

    # Repeating is idempotent → 200 with created=false
    response = client.post(
        f"/api/v1/routines/tasks/{task['id']}/completions", headers=headers
    )
    assert response.status_code == 200
    assert response.json()["created"] is False

    # Checklist reflects it
    response = client.get(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}", headers=headers
    )
    assert response.json()["completed_count"] == 1

    # Undo removes the record
    response = client.delete(
        f"/api/v1/routines/tasks/{task['id']}/completions", headers=headers
    )
    assert response.status_code == 200
    assert response.json()["undone"] is True
    assert response.json()["completed"] is False

    # Undoing again reports undone=false (nothing to remove)
    response = client.delete(
        f"/api/v1/routines/tasks/{task['id']}/completions", headers=headers
    )
    assert response.json()["undone"] is False

    response = client.get(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}", headers=headers
    )
    assert response.json()["completed_count"] == 0


def test_report_distinguishes_self_reported_from_missing(client, family):
    headers = family["caregiver_headers"]  # caregiver reports on her behalf
    profile_id = family["profile"]["id"]
    create_task(client, headers, profile_id, title="Medicine", time_label="8:00 AM")
    create_task(client, headers, profile_id, title="Breakfast", time_label="8:30 AM")
    create_task(client, headers, profile_id, title="Walk", time_label="10:00")
    tasks = client.get(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}", headers=headers
    ).json()["tasks"]

    # Complete two of three
    for task in tasks[:2]:
        response = client.post(
            f"/api/v1/routines/tasks/{task['id']}/completions", headers=headers
        )
        assert response.status_code == 201

    response = client.get(
        f"/api/v1/routines/reports/{_utc_today()}?elderly_profile_id={profile_id}",
        headers=headers,
    )
    assert response.status_code == 200
    report = response.json()
    summary = report["summary"]
    assert summary["total"] == 3
    assert summary["completed"] == 2
    assert summary["missing"] == 1
    assert summary["self_reported"] == 2
    assert summary["verified"] == 0

    statuses = [row["status"] for row in report["rows"]]
    assert statuses.count("self_reported") == 2
    assert statuses.count("not_reported") == 1
    assert "verified" not in statuses  # nothing claims independent verification

    reported_rows = [r for r in report["rows"] if r["status"] == "self_reported"]
    assert all(r["reported_by"] == "Ravi Kumar" for r in reported_rows)
    assert all(r["reported_at"] is not None for r in reported_rows)
    missing_row = [r for r in report["rows"] if r["status"] == "not_reported"][0]
    assert missing_row["reported_at"] is None
    assert missing_row["reported_by"] is None


def test_report_for_previous_day_and_list(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    task = create_task(client, headers, profile_id, title="Medicine", time_label="8:00 AM")

    past = "2026-10-20"
    response = client.post(
        f"/api/v1/routines/tasks/{task['id']}/completions?day={past}", headers=headers
    )
    assert response.status_code == 201

    # The previous day's report is retrievable from its records
    response = client.get(
        f"/api/v1/routines/reports/{past}?elderly_profile_id={profile_id}",
        headers=headers,
    )
    assert response.status_code == 200
    report = response.json()
    assert report["date"] == past
    assert report["summary"]["completed"] == 1
    row = report["rows"][0]
    assert row["status"] == "self_reported"
    assert row["reported_at"] is not None

    # A date before these tasks existed: the report invents nothing — a task
    # created after a report date never appears in that earlier report.
    response = client.get(
        f"/api/v1/routines/reports/2026-10-01?elderly_profile_id={profile_id}",
        headers=headers,
    )
    empty = response.json()
    assert empty["summary"]["completed"] == 0
    assert empty["summary"]["total"] == 0
    assert empty["rows"] == []

    # Previous reports list (explicit range)
    response = client.get(
        f"/api/v1/routines/reports?elderly_profile_id={profile_id}"
        "&start=2026-10-01&end=2026-11-30",
        headers=headers,
    )
    assert response.status_code == 200
    dates = [entry["date"] for entry in response.json()]
    assert past in dates
    entry = [e for e in response.json() if e["date"] == past][0]
    assert entry["completed"] == 1
    assert entry["total"] >= 1


def test_current_behavior_past_report_reflects_task_edits(client, family):
    """Documents provisional (not-yet-finalized) report behavior.

    Unfinalized reports are generated from the current task records, so
    EDITING a task's title changes how a past date's provisional report
    reads. Once a report is FINALIZED it is immutable and served from its
    frozen snapshot (see tests/test_reports.py); this test pins the
    provisional behavior so the difference stays explicit.
    """
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    task = create_task(
        client, headers, profile_id, title="Morning walk", time_label="8:00 AM"
    )
    past = "2026-10-20"
    client.post(
        f"/api/v1/routines/tasks/{task['id']}/completions?day={past}", headers=headers
    )

    # Report for the past day shows the ORIGINAL title
    report = client.get(
        f"/api/v1/routines/reports/{past}?elderly_profile_id={profile_id}",
        headers=headers,
    ).json()
    assert [r["title"] for r in report["rows"]] == ["Morning walk"]
    assert report["summary"]["completed"] == 1

    # Editing the task changes how that past report reads (current behavior)
    response = client.patch(
        f"/api/v1/routines/tasks/{task['id']}",
        headers=headers,
        json={"title": "Evening walk"},
    )
    assert response.status_code == 200

    report = client.get(
        f"/api/v1/routines/reports/{past}?elderly_profile_id={profile_id}",
        headers=headers,
    ).json()
    assert [r["title"] for r in report["rows"]] == ["Evening walk"]
    # The completion itself (date, status, attribution) is unchanged
    assert report["summary"]["completed"] == 1
    assert report["rows"][0]["status"] == "self_reported"


def test_delete_task_removes_completion_records(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    task = create_task(client, headers, profile_id, title="Temp", time_label="9:00 AM")
    client.post(f"/api/v1/routines/tasks/{task['id']}/completions", headers=headers)

    client.delete(f"/api/v1/routines/tasks/{task['id']}", headers=headers)

    response = client.get(
        f"/api/v1/routines/reports/{_utc_today()}?elderly_profile_id={profile_id}",
        headers=headers,
    )
    assert response.json()["rows"] == []
    assert response.json()["summary"]["total"] == 0


def test_task_and_report_access_control(client, family, stranger):
    profile_id = family["profile"]["id"]
    task = create_task(
        client, family["elder_headers"], profile_id, title="Private", time_label="8:00 AM"
    )

    # Another family: tasks and reports are off-limits
    for headers in (stranger["elder_headers"], stranger["caregiver_headers"]):
        assert (
            client.patch(
                f"/api/v1/routines/tasks/{task['id']}", headers=headers, json={"title": "x"}
            ).status_code
            == 403
        )
        assert (
            client.post(
                f"/api/v1/routines/tasks/{task['id']}/completions", headers=headers
            ).status_code
            == 403
        )
        assert (
            client.get(
                f"/api/v1/routines/tasks?elderly_profile_id={profile_id}",
                headers=headers,
            ).status_code
            == 403
        )
        assert (
            client.get(
                f"/api/v1/routines/reports/{_utc_today()}?elderly_profile_id={profile_id}",
                headers=headers,
            ).status_code
            == 403
        )
        assert (
            client.delete(
                f"/api/v1/routines/tasks/{task['id']}", headers=headers
            ).status_code
            == 403
        )

    # Unauthenticated
    assert (
        client.get(f"/api/v1/routines/tasks?elderly_profile_id={profile_id}").status_code
        == 401
    )
    # The family's own caregiver may edit
    assert (
        client.patch(
            f"/api/v1/routines/tasks/{task['id']}",
            headers=family["caregiver_headers"],
            json={"title": "Private renamed"},
        ).status_code
        == 200
    )
