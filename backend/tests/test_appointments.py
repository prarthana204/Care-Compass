"""Tests: schedules, appointment cycle state transitions, consent/refusal,
doctor confirmation, history and access control."""

from helpers import create_cycle


def _create_schedule(client, headers, profile_id, **overrides):
    payload = {
        "frequency": "monthly",
        "day_of_month": 5,
        "time": "10:30",
        "reason": "Monthly check-up",
    }
    payload.update(overrides)
    response = client.post(
        f"/api/v1/appointments/schedules?elderly_profile_id={profile_id}",
        headers=headers,
        json=payload,
    )
    return response


def test_schedule_create_list_update(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]

    response = _create_schedule(client, headers, profile_id)
    assert response.status_code == 201, response.text
    schedule = response.json()
    assert schedule["frequency"] == "monthly"
    assert schedule["day_of_month"] == 5

    response = client.get(
        f"/api/v1/appointments/schedules?elderly_profile_id={profile_id}",
        headers=headers,
    )
    assert response.status_code == 200
    assert len(response.json()) == 1

    response = client.put(
        f"/api/v1/appointments/schedules/{schedule['id']}",
        headers=headers,
        json={"day_of_month": 7},
    )
    assert response.status_code == 200
    assert response.json()["day_of_month"] == 7
    assert response.json()["frequency"] == "monthly"  # untouched


def test_schedule_validation(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    assert _create_schedule(client, headers, profile_id, day_of_month=0).status_code == 422
    assert _create_schedule(client, headers, profile_id, day_of_month=29).status_code == 422
    assert _create_schedule(client, headers, profile_id, frequency="yearly").status_code == 422
    assert _create_schedule(client, headers, profile_id, time="25:99").status_code == 422


def test_day1_to_day3_to_yes_makes_request_ready_not_confirmed(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)

    # Day 1: booking reminder becomes due
    assert cycle["stage"] == "day1Reminder"
    assert cycle["consent"] == "pending"
    assert cycle["request_status"] == "none"
    assert cycle["events"][0]["event_type"] == "day1_due"

    # Day 3: if still unbooked, confirmation question becomes due
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/day3-due", headers=headers
    )
    assert response.status_code == 200
    assert response.json()["cycle"]["stage"] == "day3Question"

    # Yes: consent recorded, request ready to send — NOT confirmed
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "yes"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["cycle"]["stage"] == "requestSent"
    assert body["cycle"]["consent"] == "yes"
    assert body["cycle"]["request_status"] == "ready_to_send"
    assert body["cycle"]["stage"] != "confirmed"
    assert body["cycle"]["doctor_reply_text"] is None
    assert body["cycle"]["doctor_responded_at"] is None
    assert "not a confirmation" in body["notification"]
    assert body["cycle"]["elderly_answered_at"] is not None


def test_doctor_confirmation_after_ready_request(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)
    client.post(f"/api/v1/appointments/cycles/{cycle['id']}/day3-due", headers=headers)
    client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "yes"},
    )

    # Start waiting for the doctor's reply (no endpoint implies dispatch)
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/await-reply", headers=headers
    )
    assert response.status_code == 200
    assert response.json()["cycle"]["stage"] == "awaitingDoctorReply"
    # The request is still only READY — nothing marked it as sent
    assert response.json()["cycle"]["request_status"] == "ready_to_send"

    # The doctor's reply is recorded separately and confirms the visit
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/doctor-reply",
        headers=headers,
        json={"reply_text": "Confirmed for 5 Nov 10:30"},
    )
    assert response.status_code == 200
    cycle_out = response.json()["cycle"]
    assert cycle_out["stage"] == "confirmed"
    assert cycle_out["doctor_reply_text"] == "Confirmed for 5 Nov 10:30"
    assert cycle_out["doctor_responded_at"] is not None
    # Confirmation never depends on (or produces) a 'sent' status
    assert cycle_out["request_status"] == "ready_to_send"

    # Full history is retrievable
    response = client.get(
        f"/api/v1/appointments/cycles/{cycle['id']}", headers=headers
    )
    event_types = [e["event_type"] for e in response.json()["events"]]
    assert event_types == [
        "day1_due",
        "day3_due",
        "consent_yes",
        "awaiting_doctor_reply",
        "doctor_confirmed",
    ]


def test_request_never_marked_sent_without_email_provider(client, family):
    """`sent` is reserved for a future email-provider confirmation.

    The former /send-request endpoint is removed: no API path may imply an
    email was dispatched, and `ready_to_send` stays distinct from `sent`.
    """
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)
    client.post(f"/api/v1/appointments/cycles/{cycle['id']}/day3-due", headers=headers)
    client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "yes"},
    )

    # The endpoint that falsely implied dispatch no longer exists
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/send-request", headers=headers
    )
    assert response.status_code == 404

    # Walk every remaining valid action; 'sent' must never appear
    for action in ("await-reply",):
        assert (
            client.post(
                f"/api/v1/appointments/cycles/{cycle['id']}/{action}",
                headers=headers,
            ).status_code
            == 200
        )
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/doctor-reply",
            headers=headers,
            json={"reply_text": "Confirmed"},
        ).status_code
        == 200
    )

    cycle_out = client.get(
        f"/api/v1/appointments/cycles/{cycle['id']}", headers=headers
    ).json()
    assert cycle_out["request_status"] == "ready_to_send"  # never 'sent'
    assert cycle_out["stage"] == "confirmed"

    # A refused cycle keeps 'none' — also never 'sent'
    other = create_cycle(client, headers, profile_id)
    client.post(f"/api/v1/appointments/cycles/{other['id']}/day3-due", headers=headers)
    client.post(
        f"/api/v1/appointments/cycles/{other['id']}/answer",
        headers=headers,
        json={"answer": "no"},
    )
    other_out = client.get(
        f"/api/v1/appointments/cycles/{other['id']}", headers=headers
    ).json()
    assert other_out["request_status"] == "none"
    assert other_out["request_status"] != "sent"


def test_refusal_records_no_request(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)
    client.post(f"/api/v1/appointments/cycles/{cycle['id']}/day3-due", headers=headers)

    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "no"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["cycle"]["stage"] == "requestDeclined"
    assert body["cycle"]["consent"] == "no"
    assert body["cycle"]["request_status"] == "none"
    assert "No appointment request should be sent" in body["notification"]

    # No request can be dispatched and no confirmation can be recorded
    # after a refusal: the send-request endpoint no longer exists at all,
    # and request_status stays 'none' (never 'sent').
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/send-request",
            headers=headers,
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/doctor-reply",
            headers=headers,
            json={"reply_text": "Confirmed"},
        ).status_code
        == 409
    )

    # The question can be re-asked (declined -> day3Question is allowed)
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/reask", headers=headers
    )
    assert response.status_code == 200
    assert response.json()["cycle"]["stage"] == "day3Question"


def test_no_response_keeps_question_open(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)
    client.post(f"/api/v1/appointments/cycles/{cycle['id']}/day3-due", headers=headers)

    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "no_response"},
    )
    assert response.status_code == 200
    assert response.json()["cycle"]["stage"] == "elderlyNoResponse"
    assert response.json()["cycle"]["consent"] == "no_response"

    # The family can be nudged in-app while waiting (no push/email is sent)
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/nudge", headers=headers
    )
    assert response.status_code == 200

    # Re-ask, then the question can still be answered later
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/reask", headers=headers
    )
    assert response.json()["cycle"]["stage"] == "day3Question"
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "yes"},
    )
    assert response.json()["cycle"]["request_status"] == "ready_to_send"


def test_invalid_transitions_are_rejected(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)

    # From Day 1 nothing but day3-due / book-directly is allowed
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/await-reply", headers=headers
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/reask", headers=headers
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/restart", headers=headers
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/nudge", headers=headers
        ).status_code
        == 409
    )
    # Consent before Day 3 is not allowed
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/answer",
            headers=headers,
            json={"answer": "yes"},
        ).status_code
        == 409
    )
    # A doctor reply can never confirm a Day 1 cycle
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/doctor-reply",
            headers=headers,
            json={"reply_text": "Confirmed"},
        ).status_code
        == 409
    )

    # Valid: day3-due, then restart is still invalid from day3Question
    client.post(f"/api/v1/appointments/cycles/{cycle['id']}/day3-due", headers=headers)
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/restart", headers=headers
        ).status_code
        == 409
    )

    # Answering "no" twice in a row is invalid (requestDeclined -> requestSent forbidden)
    client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "no"},
    )
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/answer",
            headers=headers,
            json={"answer": "yes"},
        ).status_code
        == 409
    )


def test_direct_booking_and_restart(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)

    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/book-directly", headers=headers
    )
    assert response.status_code == 200
    assert response.json()["cycle"]["stage"] == "bookedDirectly"

    # Only a confirmed/completed cycle can start the next cycle
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/restart", headers=headers
    )
    assert response.status_code == 200
    restarted = response.json()["cycle"]
    assert restarted["stage"] == "day1Reminder"
    assert restarted["consent"] == "pending"
    assert restarted["request_status"] == "none"
    assert restarted["doctor_reply_text"] is None


def test_restart_resets_after_confirmation(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)
    client.post(f"/api/v1/appointments/cycles/{cycle['id']}/day3-due", headers=headers)
    client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "yes"},
    )
    client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/doctor-reply",
        headers=headers,
        json={"reply_text": "Confirmed"},
    )
    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/restart", headers=headers
    )
    assert response.status_code == 200
    cycle_out = response.json()["cycle"]
    assert cycle_out["stage"] == "day1Reminder"
    assert cycle_out["consent"] == "pending"
    assert cycle_out["request_status"] == "none"
    assert cycle_out["doctor_responded_at"] is None


def test_appointment_history_retrieval(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    first = create_cycle(client, headers, profile_id)
    second = create_cycle(client, headers, profile_id)

    response = client.get(
        f"/api/v1/appointments/cycles?elderly_profile_id={profile_id}",
        headers=headers,
    )
    assert response.status_code == 200
    cycles = response.json()
    assert len(cycles) == 2
    # Newest first
    assert cycles[0]["id"] == second["id"]
    assert cycles[1]["id"] == first["id"]


def test_cycle_dates_stored(client, family):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(
        client,
        headers,
        profile_id,
        body={
            "target_date": "2026-11-05",
            "day1_due_date": "2026-11-01",
            "day3_due_date": "2026-11-03",
        },
    )
    assert cycle["target_date"] == "2026-11-05"
    assert cycle["day1_due_date"] == "2026-11-01"
    assert cycle["day3_due_date"] == "2026-11-03"

    response = client.put(
        f"/api/v1/appointments/cycles/{cycle['id']}/dates",
        headers=headers,
        json={"target_date": "2026-11-12"},
    )
    assert response.status_code == 200
    assert response.json()["target_date"] == "2026-11-12"


def test_appointment_access_control(client, family, stranger):
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)

    # Another family cannot read or drive the cycle
    assert (
        client.get(
            f"/api/v1/appointments/cycles?elderly_profile_id={profile_id}",
            headers=stranger["elder_headers"],
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/appointments/cycles/{cycle['id']}",
            headers=stranger["caregiver_headers"],
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/day3-due",
            headers=stranger["caregiver_headers"],
        ).status_code
        == 403
    )
    # Unauthenticated
    assert (
        client.get(
            f"/api/v1/appointments/cycles/{cycle['id']}"
        ).status_code
        == 401
    )
    # The family's own caregiver is authorized
    assert (
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/day3-due",
            headers=family["caregiver_headers"],
        ).status_code
        == 200
    )


def test_unknown_cycle_and_schedule_404(client, family):
    headers = family["elder_headers"]
    assert (
        client.get("/api/v1/appointments/cycles/999999", headers=headers).status_code
        == 404
    )
    assert (
        client.get("/api/v1/appointments/schedules/999999", headers=headers).status_code
        == 404
    )


# --- Final correction #2: truthful status labels -----------------------------


def test_consent_yes_shows_ready_to_send_display_label(client, family):
    """After Yes: status is ready_to_send, labelled truthfully (not "Email sent")."""
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)
    client.post(f"/api/v1/appointments/cycles/{cycle['id']}/day3-due", headers=headers)

    response = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "yes"},
    )
    assert response.status_code == 200
    c = response.json()["cycle"]

    # Consent and email delivery are separate states
    assert c["consent"] == "yes"
    assert c["request_status"] == "ready_to_send"
    assert c["stage"] == "requestSent"  # internal stage preserved for the UI

    # Truthful, frontend-compatible display status
    assert c["display_status"] == "ready_to_send"
    assert c["display_label"] == "Appointment request ready to send"
    assert c["email_sent"] is False
    assert c["display_label"] != "Email sent"


def test_display_status_for_every_workflow_stage(client, family):
    """Each stage carries its own truthful display_status/display_label."""
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]

    def assert_display(cycle, status_key, label):
        assert cycle["display_status"] == status_key, cycle
        assert cycle["display_label"] == label, cycle

    # Full yes-path: day1 -> day3 -> no answer -> reask -> yes -> await -> confirmed
    cycle = create_cycle(client, headers, profile_id)
    assert_display(cycle, "day1_reminder", "Booking reminder due")

    c = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/day3-due", headers=headers
    ).json()["cycle"]
    assert_display(c, "day3_question", "Confirmation question due")

    c = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "no_response"},
    ).json()["cycle"]
    assert_display(c, "no_response", "No answer from the elderly person")

    client.post(f"/api/v1/appointments/cycles/{cycle['id']}/reask", headers=headers)
    c = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/answer",
        headers=headers,
        json={"answer": "yes"},
    ).json()["cycle"]
    assert_display(c, "ready_to_send", "Appointment request ready to send")
    assert c["email_sent"] is False

    c = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/await-reply", headers=headers
    ).json()["cycle"]
    assert_display(c, "awaiting_doctor_reply", "Awaiting doctor's reply")
    assert c["request_status"] == "ready_to_send"  # still not dispatched
    assert c["email_sent"] is False

    # Doctor confirmation is separate from email delivery
    c = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/doctor-reply",
        headers=headers,
        json={"reply_text": "Confirmed for 5 Nov 10:30"},
    ).json()["cycle"]
    assert_display(c, "confirmed", "Appointment confirmed by the doctor")
    assert c["request_status"] == "ready_to_send"  # confirmation ≠ email sent
    assert c["email_sent"] is False

    c = client.post(
        f"/api/v1/appointments/cycles/{cycle['id']}/restart", headers=headers
    ).json()["cycle"]
    assert_display(c, "day1_reminder", "Booking reminder due")

    # Direct booking
    other = create_cycle(client, headers, profile_id)
    c = client.post(
        f"/api/v1/appointments/cycles/{other['id']}/book-directly", headers=headers
    ).json()["cycle"]
    assert_display(c, "booked_directly", "Visit booked directly")

    # Refusal
    third = create_cycle(client, headers, profile_id)
    client.post(f"/api/v1/appointments/cycles/{third['id']}/day3-due", headers=headers)
    c = client.post(
        f"/api/v1/appointments/cycles/{third['id']}/answer",
        headers=headers,
        json={"answer": "no"},
    ).json()["cycle"]
    assert_display(c, "request_declined", "Appointment request declined")
    assert c["email_sent"] is False


def test_email_sent_label_never_appears_without_provider_confirmation(
    client, family
):
    """"Email sent" may only ever follow request_status == `sent`.

    No endpoint in this phase can produce `sent`, so across the entire
    workflow (and its history) the label must stay truthful.
    """
    headers = family["elder_headers"]
    profile_id = family["profile"]["id"]
    cycle = create_cycle(client, headers, profile_id)
    client.post(f"/api/v1/appointments/cycles/{cycle['id']}/day3-due", headers=headers)

    seen = []
    responses = [
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/answer",
            headers=headers,
            json={"answer": "yes"},
        ),
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/await-reply", headers=headers
        ),
        client.post(
            f"/api/v1/appointments/cycles/{cycle['id']}/doctor-reply",
            headers=headers,
            json={"reply_text": "Confirmed"},
        ),
    ]
    for response in responses:
        assert response.status_code == 200, response.text
        seen.append(response.json()["cycle"])

    # Also read the cycle and the history list back
    seen.append(
        client.get(
            f"/api/v1/appointments/cycles/{cycle['id']}", headers=headers
        ).json()
    )
    seen.extend(
        client.get(
            f"/api/v1/appointments/cycles?elderly_profile_id={profile_id}",
            headers=headers,
        ).json()
    )

    for c in seen:
        # Nothing in this phase ever sets `sent` (no email provider exists)
        assert c["request_status"] != "sent", c
        assert c["email_sent"] is False, c
        # And a label may only claim delivery when delivery was confirmed
        if c["display_label"] == "Email sent":
            assert c["request_status"] == "sent", c
        # The ready-state label is the exact required wording
        if c["request_status"] == "ready_to_send" and c["stage"] == "requestSent":
            assert c["display_label"] == "Appointment request ready to send", c

    # No event or notification text claims a dispatched email either
    events = client.get(
        f"/api/v1/appointments/cycles/{cycle['id']}", headers=headers
    ).json()["events"]
    for event in events:
        assert "Email sent" not in event["detail"], event
