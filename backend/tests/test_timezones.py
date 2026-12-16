"""Timezone strategy tests (Phase 2 review, Issue 2).

Covers: IANA validation (Asia/Kolkata), fallback rules, profile-owner based
"today" resolution, and the guarantee that stored dates are never rewritten
when timezone settings change.
"""

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from app.timezones import (
    is_valid_timezone,
    local_today,
    resolve_timezone,
    today_for_profile_owner,
)
from helpers import bearer, login, register


# --- pure helper tests (deterministic) -------------------------------------


def test_iana_validation_supports_kolkata():
    assert is_valid_timezone("Asia/Kolkata")
    assert is_valid_timezone("UTC")
    assert not is_valid_timezone("Mars/Olympus")
    assert not is_valid_timezone("")
    assert not is_valid_timezone(None)


def test_resolve_timezone_falls_back_to_app_setting_then_utc():
    # Tests do not set TIMEZONE, so the app default is UTC.
    assert str(resolve_timezone("Asia/Kolkata")) == "Asia/Kolkata"
    assert str(resolve_timezone("bogus/zone")) == "UTC"
    assert str(resolve_timezone(None)) == "UTC"


def test_local_today_matches_zone_calendar_date():
    assert local_today("Asia/Kolkata") == datetime.now(ZoneInfo("Asia/Kolkata")).date()
    assert local_today("UTC") == datetime.now(timezone.utc).date()


def test_today_for_profile_owner_uses_owners_zone_not_callers():
    class FakeUser:
        timezone = "Asia/Kolkata"

    class FakeProfile:
        user = FakeUser()

    assert today_for_profile_owner(FakeProfile()) == datetime.now(
        ZoneInfo("Asia/Kolkata")
    ).date()


# --- API level --------------------------------------------------------------

def test_registration_defaults_timezone_to_app_setting(client):
    user = register(client, "elderly", "Asha Devi")
    assert user["timezone"] == "UTC"  # TIMEZONE env unset -> app default
    token, _ = login(client, user["email"])
    me = client.get("/api/v1/auth/me", headers=bearer(token)).json()
    assert me["timezone"] == "UTC"


def test_profile_update_sets_timezone(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]

    response = client.put(
        f"/api/v1/profiles/elderly/{profile_id}",
        headers=headers,
        json={"timezone": "Asia/Kolkata"},
    )
    assert response.status_code == 200
    assert response.json()["timezone"] == "Asia/Kolkata"

    # Visible on the account too
    me = client.get("/api/v1/auth/me", headers=headers).json()
    assert me["timezone"] == "Asia/Kolkata"


def test_profile_timezone_validation(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    response = client.put(
        f"/api/v1/profiles/elderly/{profile_id}",
        headers=headers,
        json={"timezone": "Mars/Olympus"},
    )
    assert response.status_code == 422
    assert "Asia/Kolkata" in response.text  # error suggests a valid example

    # Asia/Kolkata is accepted
    response = client.put(
        f"/api/v1/profiles/elderly/{profile_id}",
        headers=headers,
        json={"timezone": "Asia/Kolkata"},
    )
    assert response.status_code == 200


def test_default_dates_resolve_in_elderly_timezone_not_callers(client, family):
    """The local day comes from the elderly profile owner's zone.

    The caregiver (caller) requests the checklist with no date — the answer
    must still be the elderly person's local day, and completing a task
    without a date stores that same local date.
    """
    elder_headers = family["elder_headers"]
    caregiver_headers = family["caregiver_headers"]
    profile_id = family["profile"]["id"]

    response = client.put(
        f"/api/v1/profiles/elderly/{profile_id}",
        headers=elder_headers,
        json={"timezone": "Asia/Kolkata"},
    )
    assert response.status_code == 200

    ist_today = datetime.now(ZoneInfo("Asia/Kolkata")).date()

    # Caregiver in a different zone asks for "today's" checklist
    response = client.get(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}",
        headers=caregiver_headers,
    )
    assert response.status_code == 200
    assert response.json()["date"] == ist_today.isoformat()

    # A completion without an explicit date stores the elder's local date
    response = client.post(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}",
        headers=caregiver_headers,
        json={"title": "Medicine", "time_label": "8:00 AM"},
    )
    task_id = response.json()["id"]
    response = client.post(
        f"/api/v1/routines/tasks/{task_id}/completions",
        headers=caregiver_headers,
    )
    assert response.status_code == 201
    assert response.json()["date"] == ist_today.isoformat()


def test_stored_dates_are_not_rewritten_by_timezone_change(client, family):
    """Changing the timezone must never move previously stored dates."""
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]

    response = client.post(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}",
        headers=headers,
        json={"title": "Medicine", "time_label": "8:00 AM"},
    )
    task_id = response.json()["id"]

    past = "2026-10-20"
    response = client.post(
        f"/api/v1/routines/tasks/{task_id}/completions?day={past}",
        headers=headers,
    )
    assert response.status_code == 201
    assert response.json()["date"] == past

    # Now switch the elderly person to Asia/Kolkata
    response = client.put(
        f"/api/v1/profiles/elderly/{profile_id}",
        headers=headers,
        json={"timezone": "Asia/Kolkata"},
    )
    assert response.status_code == 200

    # The stored completion date is unchanged and still reported correctly
    response = client.get(
        f"/api/v1/routines/reports/{past}?elderly_profile_id={profile_id}",
        headers=headers,
    )
    assert response.status_code == 200
    report = response.json()
    assert report["date"] == past
    assert report["summary"]["completed"] == 1
    assert report["rows"][0]["status"] == "self_reported"
