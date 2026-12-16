"""Tests: conversation session creation, message storage and history.

The backend only stores and returns messages — it never generates replies,
never transcribes speech and never simulates the companion.
"""


def _create_session(client, headers, **fields):
    payload = {"conversation_type": "companion", "language": "en"}
    payload.update(fields)
    response = client.post(
        "/api/v1/conversations/sessions", headers=headers, json=payload
    )
    return response


def test_create_companion_and_help_sessions(client, family):
    headers = family["elder_headers"]

    response = _create_session(client, headers)
    assert response.status_code == 201, response.text
    session = response.json()
    assert session["conversation_type"] == "companion"
    assert session["language"] == "en"
    assert session["message_count"] == 0

    response = _create_session(
        client, headers, conversation_type="help", language="hi"
    )
    assert response.status_code == 201
    assert response.json()["conversation_type"] == "help"
    assert response.json()["language"] == "hi"


def test_session_validation(client, family):
    headers = family["elder_headers"]
    assert _create_session(client, headers, conversation_type="other").status_code == 422
    assert _create_session(client, headers, language="fr").status_code == 422


def test_store_and_retrieve_messages(client, family):
    headers = family["elder_headers"]
    session = _create_session(client, headers).json()

    posted = [
        {"sender": "user", "content": "Namaste, how are you?"},
        {"sender": "companion", "content": "Stored reply placeholder"},
        {"sender": "user", "content": "I need help"},
    ]
    for message in posted:
        response = client.post(
            f"/api/v1/conversations/sessions/{session['id']}/messages",
            headers=headers,
            json=message,
        )
        assert response.status_code == 201, response.text

    response = client.get(
        f"/api/v1/conversations/sessions/{session['id']}/messages", headers=headers
    )
    assert response.status_code == 200
    stored = response.json()
    assert len(stored) == 3
    assert [m["content"] for m in stored] == [m["content"] for m in posted]
    assert [m["sender"] for m in stored] == [m["sender"] for m in posted]
    assert all(m["created_at"] for m in stored)
    # Ordering is stable (oldest first)
    assert stored[0]["created_at"] <= stored[-1]["created_at"]

    # Session detail includes the history and the count
    response = client.get(
        f"/api/v1/conversations/sessions/{session['id']}", headers=headers
    )
    detail = response.json()
    assert detail["message_count"] == 3
    assert len(detail["messages"]) == 3


def test_no_reply_is_generated(client, family):
    """Storing a user message must not produce any companion output."""
    headers = family["elder_headers"]
    session = _create_session(client, headers).json()

    response = client.post(
        f"/api/v1/conversations/sessions/{session['id']}/messages",
        headers=headers,
        json={"sender": "user", "content": "Hello?"},
    )
    assert response.status_code == 201
    # The response contains exactly the stored message — nothing generated
    assert response.json()["sender"] == "user"

    response = client.get(
        f"/api/v1/conversations/sessions/{session['id']}/messages", headers=headers
    )
    messages = response.json()
    assert len(messages) == 1  # no injected companion message
    assert messages[0]["sender"] == "user"


def test_message_validation(client, family):
    headers = family["elder_headers"]
    session = _create_session(client, headers).json()

    assert (
        client.post(
            f"/api/v1/conversations/sessions/{session['id']}/messages",
            headers=headers,
            json={"sender": "user", "content": ""},
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/v1/conversations/sessions/{session['id']}/messages",
            headers=headers,
            json={"sender": "bot", "content": "hi"},
        ).status_code
        == 422
    )


def test_session_ownership(client, family, stranger):
    headers = family["elder_headers"]
    session = _create_session(client, headers).json()
    client.post(
        f"/api/v1/conversations/sessions/{session['id']}/messages",
        headers=headers,
        json={"sender": "user", "content": "Private conversation"},
    )

    # Another family cannot read or write the session (404, no existence leak)
    for other_headers in (stranger["elder_headers"], stranger["caregiver_headers"]):
        assert (
            client.get(
                f"/api/v1/conversations/sessions/{session['id']}",
                headers=other_headers,
            ).status_code
            == 404
        )
        assert (
            client.post(
                f"/api/v1/conversations/sessions/{session['id']}/messages",
                headers=other_headers,
                json={"sender": "user", "content": "intrusion"},
            ).status_code
            == 404
        )

    # Their own list contains only their own sessions
    response = client.get(
        "/api/v1/conversations/sessions", headers=stranger["elder_headers"]
    )
    assert session["id"] not in [s["id"] for s in response.json()]

    # Unauthenticated
    assert client.get("/api/v1/conversations/sessions").status_code == 401
    assert (
        client.get(f"/api/v1/conversations/sessions/{session['id']}").status_code
        == 401
    )


def test_session_list_shows_message_counts(client, family):
    headers = family["elder_headers"]
    first = _create_session(client, headers).json()
    second = _create_session(client, headers, conversation_type="help").json()
    client.post(
        f"/api/v1/conversations/sessions/{first['id']}/messages",
        headers=headers,
        json={"sender": "user", "content": "one"},
    )

    response = client.get("/api/v1/conversations/sessions", headers=headers)
    assert response.status_code == 200
    sessions = response.json()
    by_id = {s["id"]: s for s in sessions}
    assert by_id[first["id"]]["message_count"] == 1
    assert by_id[second["id"]]["message_count"] == 0


def test_session_language_field_stored(client, family):
    headers = family["elder_headers"]
    for language in ("en", "hi", "bn"):
        session = _create_session(client, headers, language=language).json()
        assert session["language"] == language
        detail = client.get(
            f"/api/v1/conversations/sessions/{session['id']}", headers=headers
        ).json()
        assert detail["language"] == language
        assert detail["conversation_type"] == "companion"


def test_session_with_profile_requires_access(client, family, stranger):
    profile_id = family["profile"]["id"]

    # Owner and linked caregiver may attach a session to the profile
    assert (
        _create_session(
            client, family["elder_headers"], elderly_profile_id=profile_id
        ).status_code
        == 201
    )
    assert (
        _create_session(
            client, family["caregiver_headers"], elderly_profile_id=profile_id
        ).status_code
        == 201
    )

    # Another family may not
    assert (
        _create_session(
            client, stranger["elder_headers"], elderly_profile_id=profile_id
        ).status_code
        == 403
    )
    # Missing profile
    assert (
        _create_session(
            client, family["elder_headers"], elderly_profile_id=999999
        ).status_code
        == 404
    )
