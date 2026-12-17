"""Permission matrix tests (final correction #4).

Covers, as explicit HTTP-level tests:
1. only the profile owner can grant caregiver access,
2. linked caregivers access only the profiles they are authorized for,
3. caregivers cannot delegate (invite more caregivers),
4. unauthorized users cannot reach another family's records,
5. unauthorized linking attempts are rejected,
6. existing legitimate links survive failed unauthorized attempts,
7. caregivers cannot change sensitive ownership/security settings,
8. timezone changes are owner-controlled,
9. caregivers keep their legitimate task-management permissions.
"""

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from app.database import SessionLocal
from app.models import ElderlyProfile
from helpers import bearer, create_task, login, register, unique_email


def _link_url(profile_id: int) -> str:
    return f"/api/v1/profiles/elderly/{profile_id}/caregivers"


def test_only_profile_owner_can_grant_caregiver_access(client, family, stranger):
    profile_id = family["profile"]["id"]

    # A linked caregiver cannot grant access to anyone (no delegation)
    extra = register(client, "caregiver", "Extra Helper")
    response = client.post(
        _link_url(profile_id),
        headers=family["caregiver_headers"],
        json={"caregiver_email": extra["email"], "relationship": "friend"},
    )
    assert response.status_code == 403
    assert "own account" in response.json()["detail"]

    # An unrelated family has no access at all — linking is rejected too
    response = client.post(
        _link_url(profile_id),
        headers=stranger["elder_headers"],
        json={"caregiver_email": extra["email"], "relationship": "friend"},
    )
    assert response.status_code == 403

    # Unauthenticated attempts are rejected outright
    response = client.post(
        _link_url(profile_id),
        json={"caregiver_email": extra["email"], "relationship": "friend"},
    )
    assert response.status_code == 401

    # The owner may grant access (the legitimate path still works)
    response = client.post(
        _link_url(profile_id),
        headers=family["elder_headers"],
        json={"caregiver_email": extra["email"], "relationship": "friend"},
    )
    assert response.status_code == 201

    # ...and the newly linked caregiver can now reach the profile
    token, _ = login(client, extra["email"])
    response = client.get(
        f"/api/v1/profiles/elderly/{profile_id}", headers=bearer(token)
    )
    assert response.status_code == 200


def test_linked_caregiver_is_scoped_to_authorized_profiles(client, family, stranger):
    family_profile = family["profile"]["id"]
    stranger_profile = stranger["profile"]["id"]

    # Authorized: own linked profile
    assert (
        client.get(
            f"/api/v1/profiles/elderly/{family_profile}",
            headers=family["caregiver_headers"],
        ).status_code
        == 200
    )
    # Not authorized: another family's profile (read or write)
    assert (
        client.get(
            f"/api/v1/profiles/elderly/{stranger_profile}",
            headers=family["caregiver_headers"],
        ).status_code
        == 403
    )
    assert (
        client.put(
            f"/api/v1/profiles/elderly/{stranger_profile}",
            headers=family["caregiver_headers"],
            json={"notes": "touched"},
        ).status_code
        == 403
    )


def test_unauthorized_users_cannot_access_other_family_records(
    client, family, stranger
):
    profile_id = family["profile"]["id"]
    task = create_task(
        client, family["elder_headers"], profile_id, title="Medicine"
    )
    headers = stranger["elder_headers"]

    # Profile, tasks, reports, appointments: everything is 403
    assert (
        client.get(f"/api/v1/profiles/elderly/{profile_id}", headers=headers).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/routines/tasks?elderly_profile_id={profile_id}", headers=headers
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/routines/reports/2026-10-20?elderly_profile_id={profile_id}",
            headers=headers,
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/routines/tasks/{task['id']}", headers=headers, json={"title": "x"}
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/appointments/cycles?elderly_profile_id={profile_id}",
            headers=headers,
        ).status_code
        == 403
    )
    # Unauthenticated access is 401
    assert (
        client.get(f"/api/v1/profiles/elderly/{profile_id}").status_code == 401
    )


def test_caregiver_cannot_change_timezone(client, family):
    """Timezone (day-boundary zone) changes are owner-controlled."""
    profile_id = family["profile"]["id"]
    url = f"/api/v1/profiles/elderly/{profile_id}"

    # Owner set UTC in the fixture — confirm, then caregiver attempt fails
    response = client.get(url, headers=family["elder_headers"]).json()
    assert response["timezone"] == "UTC"

    response = client.put(
        url,
        headers=family["caregiver_headers"],
        json={"timezone": "Asia/Kolkata"},
    )
    assert response.status_code == 403
    assert "owner" in response.json()["detail"].lower()

    # Mixed payload with a timezone attempt is rejected as a whole
    response = client.put(
        url,
        headers=family["caregiver_headers"],
        json={"notes": "edited by caregiver", "timezone": "America/New_York"},
    )
    assert response.status_code == 403
    # ...so neither field was applied
    after = client.get(url, headers=family["elder_headers"]).json()
    assert after["timezone"] == "UTC"
    assert after["notes"] == "Demo family"

    # The owner may change the timezone (including to another valid zone)
    response = client.put(
        url, headers=family["elder_headers"], json={"timezone": "Asia/Kolkata"}
    )
    assert response.status_code == 200
    assert response.json()["timezone"] == "Asia/Kolkata"

    # Invalid zones stay rejected even for the owner
    response = client.put(
        url, headers=family["elder_headers"], json={"timezone": "Mars/Olympus"}
    )
    assert response.status_code == 422


def test_caregiver_cannot_change_ownership_or_security(client, family):
    """Ownership and credentials are not reachable through profile updates."""
    profile_id = family["profile"]["id"]
    url = f"/api/v1/profiles/elderly/{profile_id}"
    elder_headers = family["elder_headers"]

    # Attempts to smuggle ownership/security fields are ignored by the schema
    response = client.put(
        url,
        headers=family["caregiver_headers"],
        json={
            "user_id": 999999,
            "email": "attacker@example.com",
            "password": "attacker-password",
            "password_hash": "whatever",
        },
    )
    assert response.status_code == 200  # only schema fields are processed

    # Ownership is untouched
    db = SessionLocal()
    try:
        profile = db.get(ElderlyProfile, profile_id)
        assert profile.user_id == family["elder"]["id"]
    finally:
        db.close()

    # Credentials and email are untouched: /me and login still work as before
    me = client.get("/api/v1/auth/me", headers=elder_headers).json()
    assert me["email"] == family["elder"]["email"]
    token, user = login(client, family["elder"]["email"], "secret123")
    assert user["email"] == family["elder"]["email"]
    assert token


def test_caregiver_keeps_task_management_permissions(client, family):
    """Legit caregiver permissions must not be removed by the tightening."""
    profile_id = family["profile"]["id"]
    cg = family["caregiver_headers"]

    task = create_task(
        client, cg, profile_id, title="Medicine", time_label="8:00 AM"
    )
    response = client.get(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}", headers=cg
    )
    assert response.status_code == 200
    assert response.json()["active_count"] >= 1

    response = client.patch(
        f"/api/v1/routines/tasks/{task['id']}", headers=cg, json={"notes": "with food"}
    )
    assert response.status_code == 200

    response = client.post(
        f"/api/v1/routines/tasks/{task['id']}/completions", headers=cg
    )
    assert response.status_code == 201
    response = client.delete(
        f"/api/v1/routines/tasks/{task['id']}/completions", headers=cg
    )
    assert response.status_code == 200

    # Ordinary profile details remain editable by the caregiver
    response = client.put(
        f"/api/v1/profiles/elderly/{profile_id}",
        headers=cg,
        json={"notes": "caregiver note"},
    )
    assert response.status_code == 200
    assert response.json()["notes"] == "caregiver note"

    # Reports stay readable and finalizable by the linked caregiver
    today = datetime.now(timezone.utc).date().isoformat()
    response = client.post(
        f"/api/v1/routines/reports/finalize?elderly_profile_id={profile_id}",
        headers=cg,
    )
    assert response.status_code == 201
    assert response.json()["date"] == today
    # (the fixture elder is pinned to UTC, so the local day is the UTC day)


def test_existing_link_survives_failed_unauthorized_attempts(client, family, stranger):
    """A failed grant attempt must not disturb the legitimate link."""
    profile_id = family["profile"]["id"]

    # Caregiver tries to delegate → rejected
    rogue = register(client, "caregiver", "Rogue Helper")
    assert (
        client.post(
            _link_url(profile_id),
            headers=family["caregiver_headers"],
            json={"caregiver_email": rogue["email"], "relationship": "friend"},
        ).status_code
        == 403
    )
    # Stranger tries to link into this family → rejected
    assert (
        client.post(
            _link_url(profile_id),
            headers=stranger["elder_headers"],
            json={"caregiver_email": rogue["email"], "relationship": "friend"},
        ).status_code
        == 403
    )

    # The original link is fully intact and still authorized
    assert (
        client.get(
            f"/api/v1/profiles/elderly/{profile_id}",
            headers=family["caregiver_headers"],
        ).status_code
        == 200
    )
    task = create_task(
        client, family["caregiver_headers"], profile_id, title="Still works"
    )
    assert task["title"] == "Still works"
    # The rogue account gained nothing
    token, _ = login(client, rogue["email"])
    assert (
        client.get(
            f"/api/v1/profiles/elderly/{profile_id}", headers=bearer(token)
        ).status_code
        == 403
    )


def test_owner_can_change_timezone_to_any_valid_iana(client, family):
    """Users can select another valid IANA timezone (owner path)."""
    profile_id = family["profile"]["id"]
    url = f"/api/v1/profiles/elderly/{profile_id}"
    for zone in ("Asia/Kolkata", "America/New_York", "Europe/London", "UTC"):
        response = client.put(
            url, headers=family["elder_headers"], json={"timezone": zone}
        )
        assert response.status_code == 200, response.text
        assert response.json()["timezone"] == zone

    # And the local day follows the selected zone
    response = client.put(
        url, headers=family["elder_headers"], json={"timezone": "Asia/Kolkata"}
    )
    assert response.status_code == 200
    ist_today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    response = client.get(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}",
        headers=family["elder_headers"],
    )
    assert response.json()["date"] == ist_today.isoformat()

    # Stored dates from the UTC era were not rewritten
    response = client.get(
        f"/api/v1/routines/reports/2026-10-20?elderly_profile_id={profile_id}",
        headers=family["elder_headers"],
    )
    assert response.status_code == 200  # readable, date label unchanged
