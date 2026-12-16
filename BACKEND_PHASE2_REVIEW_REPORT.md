# Backend Phase 2 Review Report — Required Corrections

**Project:** Care Compass — Elderly Care Coordination Agent
**Phase:** Backend Phase 2 review (corrections only; no Phase 3 work)
**Report date:** 17 November 2026
**Status:** ✅ All four review issues addressed and verified. **Phase 3 has not been started.**

---

## 1. Overview

This report answers the four required corrections from the Phase 2 review
without redesigning the application or changing its three core features
(recurring appointments, daily tasks + reports, conversation storage).

| # | Review issue | Outcome |
| --- | --- | --- |
| 1 | Appointment email status accuracy | `POST /send-request` **removed**; `ready_to_send` and `sent` stay distinct; `sent` is now unreachable by any endpoint |
| 2 | Timezone readiness | UTC behavior documented; per-user IANA timezone (`users.timezone`) added with `Asia/Kolkata` support; default dates resolve in the elderly owner's zone; **no stored date changed** |
| 3 | Historical daily reports | Current (mutable) behavior reviewed and pinned by a test; snapshot design proposed here and **since approved and implemented** (explicit finalization, migration `62c5fbe93494`) — see the update under §4 |
| 4 | Caregiver authorization | Linking restricted to the **profile owner only**; full unauthorized-link test matrix added |

Restrictions were honored: no frontend changes (`git diff HEAD -- src/` empty),
no AI/STT/TTS/LLM, no real emails/notifications/background scheduling, no
plaintext passwords or hardcoded secrets, no fake data, no locked feature
changes, and Phase 3 was not begun.

---

## 2. Issue 1 — Appointment email status accuracy

### Problem
`POST /cycles/{id}/send-request` flipped `ready_to_send → sent` even though
no email provider exists, falsely implying an email had been dispatched.

### Changes made
- **Removed the endpoint** and its service function (`mark_request_sent`) —
  route in `app/routes/appointments.py`, logic in
  `app/services/appointments.py`.
- **Kept `request_status` values distinct** (`none | ready_to_send | sent`) in
  the model, schema and API responses. `sent` is documented in code as
  **reserved for a future email-provider integration**, to be set only after
  the provider confirms successful delivery. No Phase 2 endpoint can produce
  it.
- **Workflow and consent rules preserved:** `VALID_TRANSITIONS` and
  `VALID_ACTIONS` are untouched and still mirror
  `src/data/cycleTransitions.ts`. Yes → `consent=yes` +
  `request_status=ready_to_send` + stage `requestSent`; No → refusal +
  `request_status=none` + notify-no-send; `confirmed` only via
  `doctor-reply`; reask/answer guards unchanged.
- Updated `backend/README.md` (endpoint table + explanatory note),
  `BACKEND_PHASE2_REPORT.md` (revision banner + superseded rows), and the
  model/service docstrings.

### Resulting behavior
| Moment | `request_status` |
| --- | --- |
| Created / Day 3 due | `none` |
| Yes consent | `ready_to_send` |
| Any further valid action (await-reply, doctor-reply → confirmed) | still `ready_to_send` |
| Refusal / no consent | `none` |
| "Sent by email" | **unreachable** — reserved for a future provider integration |

The stage workflow (`requestSent → awaitingDoctorReply → confirmed`) never
depended on `request_status`, so no transition rule changed.

### Tests added/updated (`tests/test_appointments.py`)
- `test_request_never_marked_sent_without_email_provider` — `/send-request`
  returns **404**; the full valid chain (Yes → await → doctor-reply) ends
  `confirmed` with `request_status == "ready_to_send"` (never `sent`); a
  refused cycle stays `"none"`.
- `test_doctor_confirmation_after_ready_request` (replaces the old
  send-request test) — confirmation path with the event log
  `day1_due, day3_due, consent_yes, awaiting_doctor_reply, doctor_confirmed`
  (no `request_sent` event exists anymore).
- `test_refusal_records_no_request` — after refusal `/send-request` → 404
  and `request_status` stays `none`.
- `test_invalid_transitions_are_rejected` — from Day 1, `await-reply` → 409
  (replaces the removed endpoint's 409 assertion).

---

## 3. Issue 2 — Timezone readiness

### Current UTC behavior (documented as found)
- **Instants** (`created_at`, `updated_at`, `reported_at`,
  `elderly_answered_at`, `doctor_responded_at`) are naive **UTC** timestamps,
  written app-side (`utcnow()` in `models/base.py`).
- **Stored dates** (`completed_date`, `target_date`, `day1_due_date`,
  `day3_due_date`) are plain calendar dates with **no zone attached**.
- **"Today"** — whenever a request omitted `day` (checklist, completion,
  undo, default report range), the server used the **UTC** calendar date.
- No timezone field existed anywhere; `Asia/Kolkata` had no representation.

### Consistent strategy prepared (implemented)
1. **Instants stay UTC** — unchanged rule, now written down in
   `app/timezones.py`'s module docstring and the README.
2. **Stored dates are local-date labels and are never converted** — changing
   a timezone never rewrites historical rows.
3. **"Today" resolves through a zone:** the elderly **profile owner's** IANA
   timezone (`users.timezone`), falling back to the `TIMEZONE` app setting,
   then UTC. A caregiver in another zone still sees the elder's local day.
4. **IANA names via stdlib `zoneinfo`** — `Asia/Kolkata` works with no
   hardcoded offsets; DST/offset changes come from tzdata. The `tzdata`
   package was added to `requirements.txt` (required on Windows).

### Changes made
- **New** `backend/app/timezones.py` — `is_valid_timezone()`,
  `resolve_timezone()` (validated writes, defensive read-time fallback to
  `datetime.timezone.utc` so a request can never crash),
  `local_today()`, `today_for_profile_owner()`.
- **Config:** `TIMEZONE` setting (default `UTC`) — documented in
  `.env.example`, local `.env`, README env table.
- **Model:** `users.timezone` (`String(40)`, NOT NULL, default `UTC`).
- **Schemas:** `timezone` on `UserPublic`, `ElderlyProfileCreate/Update/Out`,
  validated with `zoneinfo` (invalid name → **422** with an
  `Asia/Kolkata` example in the message).
- **Service:** registration stamps `settings.timezone`; profile create/update
  write `timezone` through to the user row (same pattern as `name`/`language`).
- **Routes:** default-day resolution changed from `utc_today()` to
  `today_for_profile_owner(profile)` in checklist, complete, undo,
  report-range default, and the PATCH task response. `day` passed explicitly
  is honored as-is.
- **No stored date was modified.** Existing completion/appointment dates keep
  their exact values; existing users read back `UTC`, which reproduces the
  previous behavior byte-for-byte.

---

## 4. Issue 3 — Historical daily reports (reviewed; proposal only)

> **UPDATE — implemented after approval.** The final corrections round
> approved this proposal with a refined design (explicit finalization
> instead of materialize-on-write). It is now implemented:
> `daily_report_snapshots` + `daily_report_amendments` (migration
> `62c5fbe93494`, additive), `POST /api/v1/routines/reports/finalize`,
> `POST /api/v1/routines/reports/{day}/amendments`, snapshot-aware
> `GET /reports/{day}` and `GET /reports`, and 11 tests in
> `backend/tests/test_reports.py`. The finalization semantics, frozen
> payload contents and immutability guarantees are documented in
> `backend/README.md` (Routines section). The original proposal below is
> kept for the record.

### Effect reviewed (current behavior)
Reports are **generated on the fly** from the current task rows plus
completion records:

- **Editing** a task's title changes how *previous* daily reports read —
  pinned by the new test
  `test_current_behavior_past_report_reflects_task_edits`
  (report for 2026-10-20 shows `Morning walk`, then `Evening walk` after a
  PATCH; date/status/attribution stay correct).
- **Deleting** a task cascades its completion rows, so past reports lose
  those entries entirely — already pinned by
  `test_delete_task_removes_completion_records`.
- Completion attribution (`self_reported`/`verified`) and stored dates are
  unaffected by edits; only the task-derived columns (title, time, minutes)
  drift.

### Proposed way to preserve historical reports (NOT implemented)
**Immutable daily report snapshots** — a new additive table:

```
daily_report_snapshots
  id PK
  elderly_profile_id FK
  report_date DATE          -- local-date label
  payload JSON              -- frozen rows[] + summary {completed,
                               self_reported, verified, generated_at}
  content_hash              -- detect/avoid duplicate writes
  created_at, updated_at
  UNIQUE (elderly_profile_id, report_date)
```

Write triggers (materialize-on-write, no background scheduler needed): a
snapshot is written/refreshed whenever a completion for a *past* date is
created/undone, or a task that has past completions is edited/deleted. Reads
prefer the snapshot when present and fall back to live generation for days
never touched. Nothing existing is deleted or rewritten — the migration is a
pure `CREATE TABLE` (+ optional backfill of already-passed dates).

**Migration sketch (not applied):** `alembic revision -m "add daily report
snapshots"` → `CREATE TABLE daily_report_snapshots ...` with the unique key
above; downgrade drops only that table. Destructive to historical fidelity
only if reverted after snapshots exist — hence the approval gate below.

### Should snapshots be introduced before frontend integration?
**Yes — recommendation: before.** Once the frontend displays historical
family reports, caregivers will treat them as records; retroactively changing
past content (a title edit, an accidental delete) is a trust problem that is
much cheaper to avoid now than to repair after integration. Implementing the
snapshot table first means the frontend can be written against stable
semantics from day one, avoiding a second integration pass. This was **not**
implemented in this review because it changes report semantics — it is listed
under "Decisions needing human approval".

---

## 5. Issue 4 — Caregiver authorization

### Problem
`POST /profiles/elderly/{id}/caregivers` accepted any user who could *read*
the profile — so an already-**linked caregiver could grant access to further
arbitrary accounts** (privilege escalation), and the endpoint's authorization
model was implicit.

### Changes made
- The endpoint now requires **profile ownership**:
  `profile.user_id == user.id`, else **403**
  *"Only the elderly person's own account can grant caregiver access"*.
  Linked caregivers keep read access (and the caregiver list view) but can no
  longer delegate.
- Vectors reviewed and confirmed closed:
  | Attempt | Result |
  | --- | --- |
  | Unauthenticated link | 401 |
  | Stranger family (elder or caregiver) links into another family | 403 |
  | Linked caregiver links a new account (escalation) | **403 (new)** |
  | Link to an account that doesn't exist | 404 |
  | Link to a non-caregiver role | 404 |
  | Duplicate link | 409 |
  | Elderly account linking itself | impossible (target must be `caregiver` role) |
- Owner grant → 201, and the newly linked caregiver can then read the profile
  (grant works as intended).

### Tests added (`tests/test_profiles.py`)
- `test_only_owner_can_grant_caregiver_access` — caregiver's grant attempt
  403 with the list unchanged; owner's grant 201; new caregiver can read.
- `test_link_requires_authentication` — 401.
- `test_stranger_caregiver_cannot_link_anywhere` — 403 into another family's
  profile **and** into their own family's profile (only that family's owner
  may grant), with an owner-grant sanity check.

---

## 6. Tests performed and actual results

### Automated tests (pytest, temp DB per run)
```
72 passed, 1 warning in 69.74s
```
*(At review time. After the final corrections round — immutable report
snapshots — the suite is **83 passed** with the new `test_reports.py`;
see `BACKEND_FINAL_CORRECTIONS_REPORT.md`.)*

| File | Tests | Focus |
| --- | --- | --- |
| `test_appointments.py` | 14 | state machine + "never sent" distinctions |
| `test_profiles.py` | 16 | profiles, owner-only linking matrix, doctors |
| `test_tasks.py` | 11 | tasks, completion/undo, reports, edit-effect doc test |
| `test_timezones.py` | 9 | IANA validation, zone fallback, owner-zone defaults, stored dates unchanged |
| `test_conversations.py` | 9 | storage only, no generated replies |
| `test_auth.py` | 8 | register/login/tokens/hash |
| `test_health.py` | 5 | health/CORS/docs (Phase 1) |

New in this review: **14 tests** (58 → 72). The single warning is the
upstream Starlette/httpx deprecation (pre-existing, no functional impact).

### Live server smoke (uvicorn `127.0.0.1:8000`)
```
=== 54/54 checks passed ===
```
Key checks: health/CORS allow+evil-400; register → `timezone=UTC` on
`/me`; profile default timezone; **owner links 201 / caregiver 403 /
stranger-elder 403 / stranger-caregiver 403 / unauth 401 / unknown 404 /
duplicate 409**; profile read 200 vs stranger 403; set `Asia/Kolkata` 200
and invalid zone 422; schedule/cycle 201 → day3 → **Yes →
`ready_to_send`, not confirmed** → **`/send-request` 404** → await →
doctor-reply → `confirmed` with `request_status` **still
`ready_to_send`** → restart; refusal → `none` → reask 200; invalid
transition 409; task 201 (`minutes=480`) → **default checklist date equals
the elder's Asia/Kolkata day even when the caregiver calls** → completion
without date stores that local date → idempotent 200 → report
`{completed:1, self_reported:1, verified:0}` → explicit past-date
completion keeps `2026-10-20` after the timezone change → undo 200;
cross-family tasks 403; help session + message stored, history = exactly 1
message; 404/422/401 errors. Server log confirmed every status code; server
stopped afterwards.

### Migration verification
`alembic upgrade head` → `alembic current` = `687b74f0ee52 (head)`.
Applied against the populated dev database (3 existing user rows) — all
backfilled `timezone='UTC'`, no other data touched.

### Frontend
`git diff HEAD -- src/ package.json index.html` → **empty** (no frontend
changes).

---

## 7. Database migration requirements

| Migration | Status | Change | Safety |
| --- | --- | --- | --- |
| `16330c61daaf` initial schema | already applied | 11 tables | — |
| **`687b74f0ee52` add users.timezone** | **applied in this review** | `ALTER TABLE users ADD COLUMN timezone VARCHAR(40) NOT NULL DEFAULT 'UTC'` (batch mode for SQLite) | **Non-destructive:** additive column; existing rows get `UTC`, reproducing prior behavior; no stored date is converted. Downgrade drops only this column (loses per-user overrides). |
| daily report snapshots + amendments | **approved and created in the final corrections round** — migration `62c5fbe93494` applied (§4 update) | `CREATE TABLE daily_report_snapshots` + `daily_report_amendments` (§4) | Additive; no existing data touched |

Command sequence used: `alembic revision --autogenerate -m "add users
timezone"` → added `server_default='UTC'` by hand (autogenerate omits it and
SQLite rejects a NOT NULL column on a populated table) → `alembic upgrade
head` → `alembic current`.

Note: tests still run on `create_all` against a fresh temp DB (unchanged from
Phase 2); migrations are verified manually as documented.

---

## 8. Remaining risks

1. **Reports are mutable only while provisional** — finalized reports are
   now immutable snapshots (implemented after approval, see §4 update);
   *not-yet-finalized* reports still reflect the current task records, and
   there is no scheduler that finalizes a day automatically — someone must
   call the finalize endpoint.
2. **`sent` is unreachable by design** — when an email provider is later
   integrated, its delivery-confirmation path (endpoint or worker) plus tests
   must be added; until then `request_status` never exceeds `ready_to_send`.
3. **Read-time timezone fallback is silent:** if a stored zone were ever
   invalid (writes are validated, so this is defensive), date resolution
   falls back to `TIMEZONE` then UTC instead of erroring. Also, installing
   dependencies without `tzdata` on Windows would trigger that fallback —
   `tzdata` is now in `requirements.txt` to prevent it.
4. **A linked caregiver can still edit profile fields** (pre-existing, locked
   behavior: `PUT /profiles/elderly/{id}` is owner-or-caregiver), including
   the timezone — i.e. a caregiver can shift the elder's day boundary. Only
   the owner can *grant* access (this review), but profile edits were left as
   scoped in Phase 2.
5. **No caregiver consent flow:** the owner can link any existing caregiver
   account without that person accepting; a link-invitation design would be
   needed for production.
6. Carried from Phase 2: no frontend API wiring; SQLite only; no refresh
   tokens/rate limiting; no pagination; no automatic end-of-day
   finalization (no scheduler); no task-title
   translations; tests use `create_all` (migration verified manually);
   ~80 s suite due to bcrypt cost 12; upstream Starlette httpx warning.

---

## 9. Decisions that still need human approval

1. **Immutable report snapshots (§4)** — ✅ **approved and implemented**
   after this review: explicit finalization endpoint (owner or linked
   caregiver), frozen payload with unique `(elderly_profile_id,
   report_date)` constraint, amendment history, migration
   `62c5fbe93494`. The "before frontend integration" recommendation was
   accepted.
2. **Owner-only caregiver granting** — confirm the tightened policy matches
   product intent (linked caregivers can read but never delegate). If
   delegation is wanted later, it needs an explicit permission model.
3. **Production timezone default** — new accounts inherit the `TIMEZONE` env
   setting (currently `UTC`). Confirm whether deployments should default to
   `Asia/Kolkata` instead; existing users are unaffected either way.
4. **Email-provider integration point** — when real email arrives, confirm
   where `ready_to_send → sent` is flipped (provider callback endpoint vs.
   worker) so the reserved `sent` value is set only on confirmed delivery.

---

**Phase 2 review is complete. Phase 3 has not been started.**
