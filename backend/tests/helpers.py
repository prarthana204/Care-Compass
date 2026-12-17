"""Shared HTTP helpers for the API tests.

This module performs only HTTP calls through the TestClient passed in — it
does not import the application, so it stays safe to import from conftest
before the app is configured.
"""

import uuid


def unique_email(prefix: str = "user") -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}@example.com"


def register(
    client,
    role: str,
    name: str,
    email: str | None = None,
    password: str = "secret123",
    language: str = "en",
    phone: str = "",
) -> dict:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email or unique_email(role),
            "password": password,
            "name": name,
            "role": role,
            "language": language,
            "phone": phone,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def login(client, email: str, password: str = "secret123") -> tuple[str, dict]:
    response = client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    )
    assert response.status_code == 200, response.text
    body = response.json()
    return body["access_token"], body["user"]


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def create_family(client, name: str = "Asha Devi") -> dict:
    """Elderly user + own profile + linked caregiver."""
    elder = register(client, "elderly", name)
    elder_token, _ = login(client, elder["email"])
    headers = bearer(elder_token)

    response = client.post(
        "/api/v1/profiles/elderly",
        headers=headers,
        json={
            "age": 78,
            "phone": "9876543210",
            "address": "12 River Road",
            "notes": "Demo family",
        },
    )
    assert response.status_code == 201, response.text
    profile = response.json()

    # Pin the fixture elder to UTC so date-sensitive tests are deterministic
    # regardless of the new-account default (Asia/Kolkata).
    response = client.put(
        f"/api/v1/profiles/elderly/{profile['id']}",
        headers=headers,
        json={"timezone": "UTC"},
    )
    assert response.status_code == 200, response.text
    profile = response.json()

    caregiver = register(client, "caregiver", "Ravi Kumar")
    cg_token, _ = login(client, caregiver["email"])
    cg_headers = bearer(cg_token)
    response = client.post(
        f"/api/v1/profiles/elderly/{profile['id']}/caregivers",
        headers=headers,
        json={"caregiver_email": caregiver["email"], "relationship": "son"},
    )
    assert response.status_code == 201, response.text

    return {
        "elder": elder,
        "elder_headers": headers,
        "profile": profile,
        "caregiver": caregiver,
        "caregiver_headers": cg_headers,
    }


def create_stranger_family(client) -> dict:
    """An unrelated second family (elderly + profile + own caregiver)."""
    elder = register(client, "elderly", "Meera Sen")
    token, _ = login(client, elder["email"])
    headers = bearer(token)
    response = client.post(
        "/api/v1/profiles/elderly",
        headers=headers,
        json={"age": 70, "address": "99 Other Lane"},
    )
    assert response.status_code == 201, response.text
    profile = response.json()

    # Pinned to UTC for deterministic dates (see create_family).
    response = client.put(
        f"/api/v1/profiles/elderly/{profile['id']}",
        headers=headers,
        json={"timezone": "UTC"},
    )
    assert response.status_code == 200, response.text
    profile = response.json()

    caregiver = register(client, "caregiver", "Arjun Sen")
    cg_token, _ = login(client, caregiver["email"])
    cg_headers = bearer(cg_token)
    response = client.post(
        f"/api/v1/profiles/elderly/{profile['id']}/caregivers",
        headers=headers,
        json={"caregiver_email": caregiver["email"], "relationship": "son"},
    )
    assert response.status_code == 201, response.text

    return {
        "elder": elder,
        "elder_headers": headers,
        "profile": profile,
        "caregiver": caregiver,
        "caregiver_headers": cg_headers,
    }


def create_cycle(client, headers: dict, profile_id: int, body: dict | None = None) -> dict:
    response = client.post(
        f"/api/v1/appointments/cycles?elderly_profile_id={profile_id}",
        headers=headers,
        json=body or {},
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_task(client, headers: dict, profile_id: int, **fields) -> dict:
    response = client.post(
        f"/api/v1/routines/tasks?elderly_profile_id={profile_id}",
        headers=headers,
        json=fields,
    )
    assert response.status_code == 201, response.text
    return response.json()
