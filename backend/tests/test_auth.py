"""Tests: registration, login, tokens and password storage."""

from helpers import bearer, login, register, unique_email


def test_register_login_and_me(client):
    user = register(client, "caregiver", "Ravi Kumar")
    assert user["role"] == "caregiver"
    assert "password" not in user
    assert "password_hash" not in user

    token, logged_in = login(client, user["email"])
    assert logged_in["email"] == user["email"]

    response = client.get("/api/v1/auth/me", headers=bearer(token))
    assert response.status_code == 200
    body = response.json()
    assert body["email"] == user["email"]
    assert body["role"] == "caregiver"


def test_me_requires_authentication(client):
    assert client.get("/api/v1/auth/me").status_code == 401


def test_invalid_token_rejected(client):
    response = client.get("/api/v1/auth/me", headers=bearer("not-a-real-token"))
    assert response.status_code == 401


def test_login_wrong_password(client):
    user = register(client, "elderly", "Asha Devi")
    response = client.post(
        "/api/v1/auth/login",
        json={"email": user["email"], "password": "wrong-password"},
    )
    assert response.status_code == 401


def test_login_unknown_email(client):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": unique_email("ghost"), "password": "secret123"},
    )
    assert response.status_code == 401


def test_duplicate_registration_conflict(client):
    email = unique_email("dup")
    register(client, "elderly", "Asha Devi", email=email)
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "secret123",
            "name": "Other Person",
            "role": "elderly",
        },
    )
    assert response.status_code == 409


def test_registration_validation_errors(client):
    # Password too short
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": unique_email(),
            "password": "short",
            "name": "X",
            "role": "elderly",
        },
    )
    assert response.status_code == 422

    # Unknown role
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": unique_email(),
            "password": "secret123",
            "name": "X",
            "role": "admin",
        },
    )
    assert response.status_code == 422

    # Malformed email
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "not-an-email",
            "password": "secret123",
            "name": "X",
            "role": "elderly",
        },
    )
    assert response.status_code == 422


def test_password_is_stored_hashed_not_plaintext(client):
    from sqlalchemy import select

    from app.database import SessionLocal
    from app.models import User

    plaintext = "my-plain-pw-123"
    user = register(client, "caregiver", "Ravi Kumar", password=plaintext)

    db = SessionLocal()
    try:
        row = db.scalar(select(User).where(User.email == user["email"]))
        assert row is not None
        assert row.password_hash != plaintext
        assert plaintext not in row.password_hash
        assert row.password_hash.startswith("$2")  # bcrypt format
    finally:
        db.close()
