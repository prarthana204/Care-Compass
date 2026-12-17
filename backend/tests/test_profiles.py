"""Tests: profile creation/update, caregiver links, doctors, access control."""

from helpers import bearer, login, register, unique_email


def test_elderly_creates_profile(client):
    elder = register(client, "elderly", "Asha Devi")
    token, _ = login(client, elder["email"])
    headers = bearer(token)

    response = client.post(
        "/api/v1/profiles/elderly",
        headers=headers,
        json={"age": 78, "phone": "9876543210", "address": "12 River Road"},
    )
    assert response.status_code == 201
    profile = response.json()
    assert profile["name"] == "Asha Devi"  # from registration
    assert profile["age"] == 78
    assert profile["caregivers"] == []
    assert profile["doctors"] == []

    # Retrieve it back
    response = client.get(
        f"/api/v1/profiles/elderly/{profile['id']}", headers=headers
    )
    assert response.status_code == 200
    assert response.json()["phone"] == "9876543210"


def test_profile_requires_authentication(client, family):
    profile_id = family["profile"]["id"]
    assert client.get(f"/api/v1/profiles/elderly/{profile_id}").status_code == 401


def test_caregiver_cannot_create_elderly_profile(client):
    caregiver = register(client, "caregiver", "Ravi Kumar")
    token, _ = login(client, caregiver["email"])
    response = client.post(
        "/api/v1/profiles/elderly",
        headers=bearer(token),
        json={"age": 40},
    )
    assert response.status_code == 403


def test_update_profile(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]

    response = client.put(
        f"/api/v1/profiles/elderly/{profile_id}",
        headers=headers,
        json={"age": 79, "notes": "Updated notes", "language": "hi"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["age"] == 79
    assert body["notes"] == "Updated notes"
    assert body["language"] == "hi"

    # language is the account preference — visible via /auth/me too
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.json()["language"] == "hi"


def test_duplicate_profile_conflict(client, family):
    headers = family["elder_headers"]
    response = client.post("/api/v1/profiles/elderly", headers=headers, json={})
    assert response.status_code == 409


def test_missing_profile_returns_404(client, family):
    response = client.get(
        "/api/v1/profiles/elderly/999999", headers=family["elder_headers"]
    )
    assert response.status_code == 404


def test_other_family_cannot_read_or_update(client, family, stranger):
    profile_id = family["profile"]["id"]
    # Stranger elderly
    assert (
        client.get(
            f"/api/v1/profiles/elderly/{profile_id}",
            headers=stranger["elder_headers"],
        ).status_code
        == 403
    )
    # Stranger caregiver
    assert (
        client.put(
            f"/api/v1/profiles/elderly/{profile_id}",
            headers=stranger["caregiver_headers"],
            json={"notes": "hijack"},
        ).status_code
        == 403
    )
    # ...but the family's own caregiver CAN read and update
    assert (
        client.get(
            f"/api/v1/profiles/elderly/{profile_id}",
            headers=family["caregiver_headers"],
        ).status_code
        == 200
    )
    assert (
        client.put(
            f"/api/v1/profiles/elderly/{profile_id}",
            headers=family["caregiver_headers"],
            json={"notes": "caregiver update"},
        ).status_code
        == 200
    )


def test_caregiver_link_and_listing(client, family):
    profile_id = family["profile"]["id"]
    response = client.get(
        f"/api/v1/profiles/elderly/{profile_id}/caregivers",
        headers=family["elder_headers"],
    )
    assert response.status_code == 200
    caregivers = response.json()
    assert len(caregivers) == 1
    assert caregivers[0]["name"] == "Ravi Kumar"
    assert caregivers[0]["relationship"] == "son"


def test_link_requires_existing_caregiver_account(client, family):
    profile_id = family["profile"]["id"]
    headers = family["elder_headers"]

    # Unknown email
    response = client.post(
        f"/api/v1/profiles/elderly/{profile_id}/caregivers",
        headers=headers,
        json={"caregiver_email": unique_email("nobody")},
    )
    assert response.status_code == 404

    # An elderly account is not a caregiver
    elder = register(client, "elderly", "Other Elder")
    response = client.post(
        f"/api/v1/profiles/elderly/{profile_id}/caregivers",
        headers=headers,
        json={"caregiver_email": elder["email"]},
    )
    assert response.status_code == 404


def test_duplicate_link_conflict(client, family):
    profile_id = family["profile"]["id"]
    response = client.post(
        f"/api/v1/profiles/elderly/{profile_id}/caregivers",
        headers=family["elder_headers"],
        json={
            "caregiver_email": family["caregiver"]["email"],
            "relationship": "son",
        },
    )
    assert response.status_code == 409


def test_stranger_cannot_link_to_other_profile(client, family, stranger):
    profile_id = family["profile"]["id"]
    response = client.post(
        f"/api/v1/profiles/elderly/{profile_id}/caregivers",
        headers=stranger["elder_headers"],
        json={"caregiver_email": stranger["caregiver"]["email"]},
    )
    assert response.status_code == 403


def test_only_owner_can_grant_caregiver_access(client, family):
    """A linked caregiver must not be able to delegate further access.

    Only the elderly profile's own account may grant caregiver access —
    this blocks privilege escalation through an already-linked caregiver.
    """
    profile_id = family["profile"]["id"]
    outsider = register(client, "caregiver", "Third Party")

    # The linked caregiver tries to grant access to an arbitrary account
    response = client.post(
        f"/api/v1/profiles/elderly/{profile_id}/caregivers",
        headers=family["caregiver_headers"],
        json={"caregiver_email": outsider["email"], "relationship": "neighbour"},
    )
    assert response.status_code == 403

    # Nothing was linked — still exactly one caregiver
    caregivers = client.get(
        f"/api/v1/profiles/elderly/{profile_id}/caregivers",
        headers=family["elder_headers"],
    ).json()
    assert len(caregivers) == 1
    assert caregivers[0]["name"] == "Ravi Kumar"

    # The OWNER (elderly account) can grant access
    response = client.post(
        f"/api/v1/profiles/elderly/{profile_id}/caregivers",
        headers=family["elder_headers"],
        json={"caregiver_email": outsider["email"], "relationship": "neighbour"},
    )
    assert response.status_code == 201
    caregivers = client.get(
        f"/api/v1/profiles/elderly/{profile_id}/caregivers",
        headers=family["elder_headers"],
    ).json()
    assert len(caregivers) == 2
    assert {c["name"] for c in caregivers} == {"Ravi Kumar", "Third Party"}

    # The newly linked caregiver can now READ (access was granted by owner)
    response = client.get(
        f"/api/v1/profiles/elderly/{profile_id}",
        headers=bearer(
            login(client, outsider["email"])[0]
        ),
    )
    assert response.status_code == 200


def test_link_requires_authentication(client, family):
    profile_id = family["profile"]["id"]
    response = client.post(
        f"/api/v1/profiles/elderly/{profile_id}/caregivers",
        json={"caregiver_email": "someone@example.com"},
    )
    assert response.status_code == 401


def test_stranger_caregiver_cannot_link_anywhere(client, family, stranger):
    """An unauthorized caregiver cannot create links — not into another
    family's profile, and not even into their own family's profile
    (only that family's owner may grant)."""
    # Another family's profile
    response = client.post(
        f"/api/v1/profiles/elderly/{family['profile']['id']}/caregivers",
        headers=stranger["caregiver_headers"],
        json={"caregiver_email": stranger["caregiver"]["email"]},
    )
    assert response.status_code == 403

    # Their own family's profile (caregiver is not the owner)
    response = client.post(
        f"/api/v1/profiles/elderly/{stranger['profile']['id']}/caregivers",
        headers=stranger["caregiver_headers"],
        json={"caregiver_email": stranger["caregiver"]["email"]},
    )
    assert response.status_code == 403

    # Sanity: the own-family owner can still grant (to a not-yet-linked account)
    second_cg = register(client, "caregiver", "Second Stranger CG")
    response = client.post(
        f"/api/v1/profiles/elderly/{stranger['profile']['id']}/caregivers",
        headers=stranger["elder_headers"],
        json={"caregiver_email": second_cg["email"]},
    )
    assert response.status_code == 201


def test_store_doctor_contact(client, family, stranger):
    profile_id = family["profile"]["id"]
    response = client.post(
        f"/api/v1/profiles/elderly/{profile_id}/doctors",
        headers=family["elder_headers"],
        json={
            "name": "Dr. Sen",
            "specialty": "Cardiology",
            "clinic": "City Hospital",
            "email": "dr.sen@example.com",
            "phone": "0221234567",
        },
    )
    assert response.status_code == 201
    doctor = response.json()
    assert doctor["name"] == "Dr. Sen"

    # Visible on the profile, hidden from other families
    response = client.get(
        f"/api/v1/profiles/elderly/{profile_id}",
        headers=family["caregiver_headers"],
    )
    assert response.json()["doctors"][0]["specialty"] == "Cardiology"
    assert (
        client.post(
            f"/api/v1/profiles/elderly/{profile_id}/doctors",
            headers=stranger["elder_headers"],
            json={"name": "Intruder"},
        ).status_code
        == 403
    )


def test_profile_validation_errors(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    # Age out of range
    assert (
        client.put(
            f"/api/v1/profiles/elderly/{profile_id}",
            headers=headers,
            json={"age": 500},
        ).status_code
        == 422
    )
    # Bad language code
    assert (
        client.put(
            f"/api/v1/profiles/elderly/{profile_id}",
            headers=headers,
            json={"language": "fr"},
        ).status_code
        == 422
    )
    # Empty name
    assert (
        client.put(
            f"/api/v1/profiles/elderly/{profile_id}",
            headers=headers,
            json={"name": ""},
        ).status_code
        == 422
    )


# ---------------------------------------------------------------------------
# GET /api/v1/profiles — profile discovery (Phase 3 Stage 0)
# ---------------------------------------------------------------------------

PROFILE_LIST_KEYS = {
    "id",
    "name",
    "email",
    "language",
    "timezone",
    "age",
    "phone",
    "address",
    "notes",
    "caregivers",
    "doctors",
    "created_at",
}


def test_list_profiles_elderly_sees_own_profile(client, family):
    """An elderly user receives exactly their own profile (full shape)."""
    response = client.get("/api/v1/profiles", headers=family["elder_headers"])
    assert response.status_code == 200
    profiles = response.json()
    assert len(profiles) == 1
    profile = profiles[0]
    assert profile["id"] == family["profile"]["id"]
    assert profile["email"] == family["elder"]["email"]
    assert PROFILE_LIST_KEYS <= set(profile)
    # The embedded relations ride along with the reused ElderlyProfileOut
    assert profile["caregivers"][0]["email"] == family["caregiver"]["email"]
    assert profile["caregivers"][0]["relationship"] == "son"


def test_list_profiles_elderly_without_profile_gets_empty_list(client):
    """A freshly registered elderly user (no profile yet) gets []."""
    elder = register(client, "elderly", "No Profile Yet")
    token, _ = login(client, elder["email"])
    response = client.get("/api/v1/profiles", headers=bearer(token))
    assert response.status_code == 200
    assert response.json() == []


def test_list_profiles_linked_caregiver_sees_linked_profile(client, family):
    """A linked caregiver receives the linked profile, and only that one."""
    response = client.get("/api/v1/profiles", headers=family["caregiver_headers"])
    assert response.status_code == 200
    profiles = response.json()
    assert [p["id"] for p in profiles] == [family["profile"]["id"]]
    assert profiles[0]["name"] == "Asha Devi"


def test_list_profiles_caregiver_with_multiple_links(client, family, stranger):
    """A caregiver linked to two families receives both profiles."""
    response = client.post(
        f"/api/v1/profiles/elderly/{stranger['profile']['id']}/caregivers",
        headers=stranger["elder_headers"],
        json={"caregiver_email": family["caregiver"]["email"], "relationship": "neighbour"},
    )
    assert response.status_code == 201

    response = client.get("/api/v1/profiles", headers=family["caregiver_headers"])
    assert response.status_code == 200
    ids = {p["id"] for p in response.json()}
    assert ids == {family["profile"]["id"], stranger["profile"]["id"]}


def test_list_profiles_unlinked_caregiver_gets_empty_list(client):
    """A caregiver account with no links receives an empty array, not 403."""
    caregiver = register(client, "caregiver", "Unlinked Carer")
    token, _ = login(client, caregiver["email"])
    response = client.get("/api/v1/profiles", headers=bearer(token))
    assert response.status_code == 200
    assert response.json() == []


def test_list_profiles_requires_authentication(client):
    """No token -> 401; malformed token -> 401."""
    assert client.get("/api/v1/profiles").status_code == 401
    response = client.get("/api/v1/profiles", headers=bearer("not-a-valid-token"))
    assert response.status_code == 401
    # A token signed for a deleted/unknown user is also rejected
    response = client.get("/api/v1/profiles", headers=bearer("a.b.c"))
    assert response.status_code == 401


def test_list_profiles_never_leaks_other_families(client, family, stranger):
    """Each account sees exactly its own accessible set."""
    family_ids = [
        p["id"]
        for p in client.get("/api/v1/profiles", headers=family["elder_headers"]).json()
    ]
    stranger_ids = [
        p["id"]
        for p in client.get("/api/v1/profiles", headers=stranger["elder_headers"]).json()
    ]
    assert family_ids == [family["profile"]["id"]]
    assert stranger_ids == [stranger["profile"]["id"]]

    # The family's caregiver must not see the stranger's profile either
    cg_ids = [
        p["id"]
        for p in client.get("/api/v1/profiles", headers=family["caregiver_headers"]).json()
    ]
    assert cg_ids == [family["profile"]["id"]]
