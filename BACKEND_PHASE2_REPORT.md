# Backend Phase 2 Report — Feature Implementation

**Project:** Care Compass — Elderly Care Coordination Agent
**Phase:** Backend Phase 2 (feature implementation on the Phase 1 FastAPI foundation)
**Status:** ✅ Complete — ready for review. **Phase 3 has not been started.**
**Report date:** 17 November 2026

> **Revised after review** — the Phase 2 review corrections (email status
> accuracy, timezone strategy, historical reports, caregiver authorization)
> supersede parts of this document where noted. See
> `BACKEND_PHASE2_REVIEW_REPORT.md`. In particular, the `/send-request`
> endpoint was removed during review, daily default dates now resolve through
> the elderly owner's timezone, and caregiver links are owner-only.

---

## 0. Scope and restrictions compliance

Implemented in this phase: elderly/caregiver profiles, the recurring-appointment
agent, the daily checklist with family reports, conversation storage, and
authentication/authorization — with Alembic migrations and automated tests.

Restrictions honored:

| Restriction | How it was honored |
| --- | --- |
| No frontend changes | Nothing under `src/` was modified; the frontend still makes no API calls. |
| No AI / STT / TTS / LLM | Conversation endpoints only store and return messages. No generation anywhere. |
| No simulated AI responses | No endpoint ever produces a companion reply; a test asserts that storing a user message adds nothing else. |
| No real emails / notifications / scheduling | Nothing implies dispatch: there is no send endpoint at all (the review removed `/send-request`); `nudge` only appends an in-app event. Day 1/Day 3 are explicit API actions, not timers. |
| No plaintext passwords | bcrypt hashes only (verified by test against the database). |
| No hardcoded keys/credentials | `SECRET_KEY` comes from env/`.env`; when empty, a random per-process key is generated (never committed). |
| No fake data / fake completions | Completions only exist when an authenticated user explicitly posts them; reports read the real records. |
| No locked feature changes | The stage set and transition table mirror the frontend's `src/data/cycleTransitions.ts` exactly (8 stages, same edges). |
| No Phase 3 | Stopped after this report. |

---

## 1. Database schema and relationships

SQLite (`backend/care_compass.db`) via SQLAlchemy 2.x. 11 tables:

```
users ──1:1── elderly_profiles ──1:N── doctor_contacts
   │                │
   │                ├──1:N── caregiver_links ──N:1── users (caregiver)
   │                ├──1:N── recurring_schedules
   │                ├──1:N── appointment_cycles ──1:N── appointment_events
   │                └──1:N── daily_tasks ──1:N── task_completions ──N:1── users
   │
   └──1:N── conversation_sessions ──N:1── elderly_profiles (optional)
                     └──1:N── conversation_messages
```

| Table | Purpose | Key columns |
| --- | --- | --- |
| `users` | Login identity for elderly & caregivers | `email` (unique), `password_hash` (bcrypt), `name`, `phone`, `role` (`elderly`\|`caregiver`), `language` (`en`\|`hi`\|`bn`) |
| `elderly_profiles` | Care profile of one elderly user | `user_id` (FK, unique), `age`, `phone`, `address`, `notes` |
| `caregiver_links` | Elderly↔caregiver association (authorization source) | `caregiver_user_id`, `elderly_profile_id`, `relationship`; unique pair |
| `doctor_contacts` | Doctors of an elderly profile | `name`, `specialty`, `clinic`, `email`, `phone` |
| `recurring_schedules` | Recurring appointment schedule | `frequency` (`monthly`\|`weekly`), `day_of_month` (1–28), `time`, `reason` |
| `appointment_cycles` | One booking cycle of the agent | `stage`, `consent`, `request_status`, `target_date`, `day1_due_date`, `day3_due_date`, `doctor_reply_text`, `doctor_responded_at`, `elderly_answered_at` |
| `appointment_events` | Append-only audit trail per cycle | `event_type`, `detail`, `created_at` |
| `daily_tasks` | Recurring daily checklist task | `title`, `time_label`, `notes`, `minutes`, `active` |
| `task_completions` | Task done on one date | `task_id` + `completed_date` (unique), `reported_by_user_id`, `verification_status`, `reported_at` |
| `conversation_sessions` | A conversation | `user_id`, `elderly_profile_id?`, `conversation_type` (`companion`\|`help`), `language` |
| `conversation_messages` | One stored message | `session_id`, `sender` (`user`\|`companion`), `content` |

Design notes:

- **`name`/`language` live on `users`** (single source of truth); profile
  responses join them, and profile updates write through to the user row.
- FK cascades: deleting a profile removes its links/doctors/schedules/cycles/
  tasks; deleting a task removes its completions; deleting a session removes
  its messages. `reported_by` and `schedule_id` use `SET NULL`.
- Timestamps are app-side naive-UTC with **microsecond** precision
  (`utcnow()` in `models/base.py`) — SQLite's `CURRENT_TIMESTAMP` is only
  second-precision, which would make message/event ordering unreliable.
- `task_completions.verification_status` supports `self_reported` and
  `verified`; this phase only ever writes `self_reported`.

## 2. Models created

All under `backend/app/models/` (importing `app.models` registers every table
for Alembic autogeneration):

1. `User` — `user.py`
2. `ElderlyProfile`, `CaregiverLink`, `DoctorContact` — `profile.py`
3. `RecurringSchedule`, `AppointmentCycle`, `AppointmentEvent` — `appointment.py`
4. `DailyTask`, `TaskCompletion` — `routine.py`
5. `ConversationSession`, `ConversationMessage` — `conversation.py`

Plus the shared `Base` and `utcnow()` helper in `base.py`.

## 3. API endpoints and purposes

Base prefix **`/api/v1`** (health stays at `/health` from Phase 1).
30 paths total; interactive list at `/docs`.

**Auth — `/api/v1/auth`**

| Method & path | Purpose |
| --- | --- |
| `POST /register` | Create elderly/caregiver account → 201 (409 duplicate) |
| `POST /login` | Credentials → `{access_token, token_type, user}` |
| `GET /me` | Current user (401 without valid token) |

**Profiles — `/api/v1/profiles`**

| Method & path | Purpose |
| --- | --- |
| `POST /elderly` | Register caller's own elderly profile (elderly role only → 403) |
| `GET /elderly/{id}` | Read profile incl. caregivers + doctors (owner or linked caregiver) |
| `PUT /elderly/{id}` | Partial update (name/language write through to the user row) |
| `POST /elderly/{id}/caregivers` | Link caregiver by email → 201 (404 no account, 409 duplicate) |
| `GET /elderly/{id}/caregivers` | List linked caregivers |
| `POST /elderly/{id}/doctors` | Store a doctor contact → 201 |

**Appointments — `/api/v1/appointments`**

| Method & path | Purpose |
| --- | --- |
| `POST/GET /schedules?elderly_profile_id=` | Create / list recurring schedules |
| `GET/PUT /schedules/{id}` | Read / update a schedule |
| `POST /cycles?elderly_profile_id=` | Start a cycle at Day 1 (records `day1_due` event) |
| `GET /cycles?elderly_profile_id=` | Appointment history, newest first |
| `GET /cycles/{id}` | One cycle with full event log |
| `PUT /cycles/{id}/dates` | Store/update `target_date`, `day1_due_date`, `day3_due_date` |
| `POST /cycles/{id}/day3-due` | Day 1 → Day 3 (still unbooked) |
| `POST /cycles/{id}/answer` | `{answer: yes\|no\|no_response}` — consent/refusal |
| `POST /cycles/{id}/reask` | Re-ask after no-answer or refusal |
| ~~`POST /cycles/{id}/send-request`~~ | **Removed in review** — no endpoint may imply an email was dispatched (`sent` is reserved for a future provider integration) |
| `POST /cycles/{id}/await-reply` | Request → awaiting doctor reply |
| `POST /cycles/{id}/doctor-reply` | Record doctor's reply → **only path to `confirmed`** |
| `POST /cycles/{id}/book-directly` | Family booked directly |
| `POST /cycles/{id}/restart` | Confirmed/direct → new Day 1 cycle (resets consent/request/doctor fields) |
| `POST /cycles/{id}/nudge` | In-app nudge record (no push/email sent) |

**Routines — `/api/v1/routines`**

| Method & path | Purpose |
| --- | --- |
| `POST /tasks?elderly_profile_id=` | Create daily task (`minutes` parsed from `time_label` if omitted) |
| `GET /tasks?elderly_profile_id=&day=` | Day's checklist sorted by minutes (default: the elderly owner's local day — review revision; was UTC) |
| `PATCH /tasks/{id}` | Edit provided fields only (time change re-parses minutes) |
| `DELETE /tasks/{id}` | Delete task + its completion records |
| `POST /tasks/{id}/completions?day=` | Mark complete → 201; repeat → 200 idempotent |
| `DELETE /tasks/{id}/completions?day=` | Undo completion (`undone: true/false`) |
| `GET /reports/{day}?elderly_profile_id=` | Daily report: frozen snapshot when finalized, otherwise generated from that day's records (finalization endpoints added in the final corrections — see `BACKEND_PHASE2_REVIEW_REPORT.md` §4) |
| `GET /reports?elderly_profile_id=&start=&end=` | Previous daily reports (default last 30 days) |

**Conversations — `/api/v1/conversations` (storage only)**

| Method & path | Purpose |
| --- | --- |
| `POST /sessions` | Create `companion`/`help` session in `en`/`hi`/`bn` |
| `GET /sessions` | Own sessions with message counts |
| `GET /sessions/{id}` | Session + full history |
| `POST /sessions/{id}/messages` | Store one message |
| `GET /sessions/{id}/messages` | Stored history, oldest first |

**Status codes:** 201 creation, 200 success, 400/422 invalid input, 401 no/invalid
token, 403 unauthorized family/role, 404 missing or invisible resource, 409
conflict (duplicate, invalid transition), 500 unexpected (JSON, logged).

## 4. Authentication and authorization implementation

- **Hashing:** `bcrypt` (`security.hash_password` / `verify_password`) —
  salted one-way hashes; plaintext never stored (test asserts against DB).
- **Tokens:** PyJWT HS256 JWTs with `sub` (user id), `role`, `iat`, `exp`
  (default 12 h, `ACCESS_TOKEN_EXPIRE_MINUTES`). Signed with `SECRET_KEY` from
  env/`.env`; empty → random per-process key (dev-safe, no hardcoded secret).
- **Dependencies (`app/deps.py`):**
  - `get_current_user` — parses `Authorization: Bearer`, verifies JWT, loads
    the user → 401 otherwise (missing header, bad scheme, invalid/expired
    token, deleted user).
  - `require_elderly` / `require_caregiver` — role gates → 403.
  - `get_accessible_profile` — loads the profile and enforces
    **owner or linked caregiver**: missing → 404, other family → 403.
- **Family isolation:** every profile-scoped endpoint (profiles, schedules,
  cycles, tasks, reports, session-with-profile) resolves access through the
  same rule, backed by `caregiver_links`. Conversation sessions are
  owner-only; other users get 404 (no existence leak).
- **Errors:** `IntegrityError` → 409 handler; unhandled exceptions → logged
  JSON 500; FastAPI's standard validation errors → 422.

## 5. Appointment state-transition explanation

The stage set and allowed edges are copied from the frontend's
`VALID_TRANSITIONS` (`src/data/cycleTransitions.ts`) — no workflow change:

```
day1Reminder        → day3Question | bookedDirectly
day3Question        → requestSent | requestDeclined | elderlyNoResponse | bookedDirectly
elderlyNoResponse   → day3Question | requestSent | requestDeclined | bookedDirectly
requestDeclined     → day3Question | bookedDirectly
requestSent         → awaitingDoctorReply | confirmed
awaitingDoctorReply → confirmed
confirmed           → day1Reminder (restart)
bookedDirectly      → day1Reminder (restart)
```

Anything else → **409 Conflict** with `Invalid transition: X -> Y`. Every
successful action appends an `appointment_events` row (audit history).

Required behaviors and how each maps to an endpoint:

| Requirement | Implementation |
| --- | --- |
| **Day 1** reminder due | `POST /cycles` creates the cycle at `day1Reminder` with a `day1_due` event (dates stored via body or `PUT /cycles/{id}/dates`). |
| **Day 3** confirmation due (if still unbooked) | `POST /cycles/{id}/day3-due`: `day1Reminder → day3Question` (`day3_due` event). |
| **Yes** → consent + request *ready to send* | `POST /answer {yes}`: `consent=yes`, `request_status=ready_to_send`, stage → `requestSent`. Response states the request is *not* a confirmation; `doctor_reply_text` stays `null`. |
| **No** → refusal + notify app layer nothing is sent | `POST /answer {no}`: `consent=no`, `request_status` stays `none`, stage → `requestDeclined`; response `notification`: *"The elderly person declined. No appointment request should be sent."* |
| No answer | `POST /answer {no_response}` → `elderlyNoResponse`; question stays open; re-ask or answer later. |
| Request tracking | **No endpoint marks a request as sent** (review revision — `/send-request` was removed). Yes consent sets `request_status=ready_to_send`; the `sent` value is reserved for a future email-provider integration that may only set it after confirmed delivery. |
| **Doctor confirmation is separate** | Only `POST /doctor-reply` sets `confirmed`, writing `doctor_reply_text` + `doctor_responded_at`. Ready/sent/request stages can never become `confirmed`. |

Additional rules: `reask` is guarded at action level to
`elderlyNoResponse | requestDeclined` (a question can only be *re*-asked once
it was asked — stricter than the bare stage table, which would technically
allow `day1Reminder → day3Question`); `restart` resets
consent/request/doctor fields; `nudge` only while waiting for an answer or a
reply (in-app record only).

State fields are independent by design: `stage` (workflow position),
`consent` (`pending|yes|no|no_response`), `request_status`
(`none|ready_to_send|sent`) — so "ready" or "sent" is never confused with
"confirmed".

## 6. Task and daily-report implementation

- **Create:** `POST /tasks` — `minutes` parsed from `time_label`
  (`8:30 AM` → 510) when not given; `active` defaults true (recurring daily).
- **Edit:** `PATCH /tasks/{id}` — only provided fields change; a new
  `time_label` re-parses `minutes` unless `minutes` is given explicitly.
- **Delete:** `DELETE /tasks/{id}` — hard delete; completion rows cascade away
  (mirrors the frontend's delete behavior).
- **Checklist:** `GET /tasks?...&day=` — active tasks sorted by
  `(minutes, id)` with per-date completion flags; default day is today in
  the elderly owner's timezone.
- **Complete:** `POST /tasks/{id}/completions?day=` — unique per
  (task, date); records `reported_by_user_id`, `verification_status =
  self_reported`, `reported_at`. First call → 201 `created:true`, repeat →
  200 `created:false` (idempotent).
- **Undo:** `DELETE /tasks/{id}/completions?day=` — removes the row
  (`undone:true`); second call `undone:false`.
- **Report:** `GET /reports/{day}` — rows = tasks that existed on that local
  date (a task created after the date never appears) ∪ any task with a
  completion that date, ordered by minutes; each row's `status` is
  `self_reported` | `verified` | `not_reported`, with `notes`,
  `reported_at`, `reported_by` and `reported_by_user_id` attribution;
  summary counts `total/completed/missing/self_reported/verified`.
  This phase writes **only** `self_reported` — nothing ever claims independent
  verification, and `verified` counts are always 0.
  *Revised after final corrections:* until finalized the report is
  provisional (generated from current records); `POST /reports/finalize`
  freezes it into an immutable snapshot that task edits/deletions can never
  change, repeated finalization returns 409, and corrections are appended
  via `POST /reports/{day}/amendments`.
- **Previous reports:** `GET /reports?start=&end=` lists dates with completion
  activity plus per-date `completed/total` summaries (default: last 30 days);
  finalized dates show their frozen summary and `finalized: true`.

## 7. Conversation storage implementation

- `POST /sessions` creates a session with `conversation_type`
  (`companion` | `help`) and `language` (`en` | `hi` | `bn`); optional
  `elderly_profile_id` must be accessible (403 otherwise).
- `POST /sessions/{id}/messages` stores `{sender: user|companion, content}`
  verbatim. **Nothing is generated in response** — the response contains only
  the stored message, and a test asserts history length stays at what was
  posted (no injected companion reply).
- `GET /sessions/{id}/messages` returns history ordered by
  `(created_at, id)`; `GET /sessions` lists own sessions with counts.
- Ownership: another family receives 404 for read/write (no existence leak).
- The `companion` sender exists purely so a future AI integration can store
  its replies; this backend never uses it to produce output. No LLM, no
  STT/TTS, no simulated assistant behavior.

## 8. Database migration instructions

Alembic is initialized at `backend/alembic/` (`alembic.ini` at `backend/`).
`alembic/env.py` reads `DATABASE_URL` from app settings (env/`.env`) and uses
`Base.metadata` (all models imported) with `render_as_batch=True` for SQLite.

```bash
cd backend

alembic upgrade head                 # apply all migrations
alembic current                      # show current revision
alembic downgrade -1                 # roll back one step
alembic revision --autogenerate -m "describe change"   # after editing models
```

**Verified in this phase:**

- `alembic revision --autogenerate -m "initial schema"` detected all 11
  tables + indexes → revision **`16330c61daaf`**.
- `alembic upgrade head` applied cleanly; `alembic current` →
  `16330c61daaf (head)` against `backend/care_compass.db`.

App startup also runs `Base.metadata.create_all()` as a convenience fallback
for a fresh dev database; it never alters existing tables — schema changes go
through Alembic. Tests use `create_all` on a temporary database (documented
below).

## 9. Tests performed and actual results

### Automated tests (pytest)

Command: `.\.venv\Scripts\python.exe -m pytest -v` from `backend/` (Python
3.12.10, Windows). Test DB: fresh temporary SQLite file per run
(`tests/conftest.py`), never the dev database.

**Result: `58 passed, 1 warning in 63.22s`** — zero failures.

| File | Tests | Covers |
| --- | ---: | --- |
| `test_auth.py` | 8 | register/login/me, wrong password 401, unknown email 401, invalid token 401, duplicate 409, validation 422, **password stored as bcrypt hash (DB-level check)** |
| `test_profiles.py` | 13 | profile create/read/update, 401/403/404 paths, duplicate 409, caregiver link (ok/404/409), cross-family 403 both directions, doctor contacts, validation 422 |
| `test_appointments.py` | 13 | schedule CRUD + validation, **Day1→Day3→Yes = ready_to_send, never confirmed**, send/await/doctor-reply→confirmed with full event log, refusal (no request, no confirm), no-response + reask + nudge, 8 invalid-transition 409s, direct booking + restart, history order, dates, access control, 404s |
| `test_tasks.py` | 10 | create (minutes parsing) + 422, edit, delete, checklist sort/default-today, **complete (201) / idempotent (200) / undo (true→false)**, report statuses (`self_reported`/`not_reported`, **0 verified**), previous-day report + list, delete cascades completions, cross-family 403 + 401 |
| `test_conversations.py` | 9 | both conversation types, 422 validation, message store/retrieve in order, **no reply generated**, message validation, ownership 404 + list isolation + 401, counts, all three languages, profile-linked sessions 201/403/404 |
| `test_health.py` (Phase 1) | 5 | health, JSON 404, CORS allow/deny, `/docs` — unchanged, still passing |

Notes: two issues found and fixed during the test rounds — (1) `reask` from
Day 1 was accepted by the bare stage table, so an action-level guard was added
(re-ask only after no-answer/refusal); (2) one report test initially created
2 tasks while asserting 3 (test fixed). One upstream warning:
`StarletteDeprecationWarning: Using httpx with starlette.testclient is
deprecated; install httpx2` — harmless, from Starlette 1.10, not our code.

### Live server smoke (uvicorn on `127.0.0.1:8000`)

> *Original Phase 2 run. During review `/send-request` was removed and the
> caregiver-link endpoint was restricted to the owner; the re-run smoke for
> the corrected behavior is recorded in
> `BACKEND_PHASE2_REVIEW_REPORT.md` §Tests.*

Ran an end-to-end script against the real server: **34/34 checks PASSED**, incl.:

- `/health` 200; CORS allows `http://localhost:5173`, rejects `evil.example`
  (preflight → 400); `/docs` 200.
- Register elderly + caregiver → login → profile 201 → link 201 → linked
  caregiver reads profile → **stranger family 403**.
- Schedule 201 → cycle 201 (`day1Reminder`) → day3-due → **Yes →
  `ready_to_send`, stage `requestSent`, explicitly not confirmed** →
  (originally: send-request →) await-reply → **doctor-reply → `confirmed`** with reply text;
  restart → Day 1; reask from Day 1 → 409.
- Task 201 (`minutes=480`) → complete 201 `self_reported` → repeat 200
  idempotent → report `{completed:1, self_reported:1, verified:0}` → undo true.
- Help session (`bn`) → store message → history = exactly 1 stored message
  (nothing generated).
- Errors: 404 missing profile, 422 invalid body, 401 bad token, 404 unknown
  path (JSON).
- Server log shows correct status codes for every request
  (`201/200/401/403/404/409/422`) and startup line
  `Database engine ready (sqlite:///./care_compass.db)`.

### Migration verification

`alembic revision --autogenerate` (11 tables detected) → `alembic upgrade
head` → `alembic current` = `16330c61daaf (head)`.

## 10. Commands to run the backend

All from `backend/` (Windows shown; macOS/Linux use `source .venv/bin/activate`
and `python -m ...`):

```bash
# 1. one-time setup
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env            # then set SECRET_KEY (see .env.example)

# 2. database
.venv\Scripts\alembic.exe upgrade head

# 3. run
.venv\Scripts\python.exe -m uvicorn app.main:app --reload
# or: .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# 4. test
.venv\Scripts\python.exe -m pytest -v
```

Swagger UI: <http://localhost:8000/docs> · Health: <http://localhost:8000/health>

**Dependencies added in Phase 2** (`requirements.txt`, bounded ranges):
alembic 1.20.1, PyJWT 2.15.1, bcrypt 4.3.0, email-validator 2.4.0
(installed); plus the Phase 1 set (fastapi 0.163.1, starlette 1.10.0,
sqlalchemy 2.1.8, pydantic 2.14.3, pydantic-settings 2.16.3, uvicorn 0.54.0,
pytest 8.4.2, httpx 0.28.1).

**File inventory:** 52 files under `backend/` (all still uncommitted — the
working tree contains this report, `BACKEND_PHASE1_REPORT.md` and `backend/`
as untracked paths, awaiting your review before any commit).

## 11. Known limitations and unfinished work

1. **No frontend integration** — the frontend is untouched and makes no API
   calls; wiring it up is future (Phase 3) work.
2. **No email, notifications or background scheduling** (by restriction) —
   Day 1/Day 3 are advanced by explicit API calls; a future scheduler/
   notification layer must call them. No endpoint dispatches anything
   (`/send-request` was removed in review); `nudge` is only an event row.
3. **Provisional vs finalized reports** (updated after final corrections) —
   not-yet-finalized reports are generated from current task records, so
   editing/deleting tasks changes how a *provisional* past report reads.
   Reports are now finalized explicitly (`POST /reports/finalize`) into
   immutable snapshots — once finalized they never change. There is still
   no background scheduler that would finalize a day automatically.
4. **No task title translations** — backend stores one `title` (the frontend's
   `titleByLang` is display-layer); multilingual task storage would be a
   schema addition later.
5. **No verification mechanism for completions** — `verified` exists in the
   schema but nothing can produce it yet (by design: no false claims).
6. **Auth scope** — no refresh tokens, logout/blacklist, rate limiting or
   lockout; tokens live 12 h. No password reset. HTTPS assumed in production.
7. **SQLite only** — no production database; switching needs a `DATABASE_URL`
   change + migration testing.
8. **No pagination** — cycle/session/task/message/history lists return
   everything (fine at prototype scale).
9. **No delete/unlink endpoints** for schedules, doctors, caregiver links, or
   sessions (create/read/update only, as scoped).
10. **Tests don't execute Alembic** — they use `create_all` on a temp DB;
    the migration was verified manually instead.
11. **bcrypt cost 12** makes the suite take ~80 s (83 tests, many logins).
12. **Upstream warning** in test output (Starlette/httpx deprecation) — no
    functional impact.
13. **Timezones (review revision)** — instants are stored in UTC and stored
    dates are plain labels; default "today" now resolves through the elderly
    owner's IANA timezone (`users.timezone`, default `UTC`, `Asia/Kolkata`
    supported). Stored dates are never converted. See
    `BACKEND_PHASE2_REVIEW_REPORT.md` §2.

---

**Phase 2 is complete and has been through review. Phase 3 has not been started.**
