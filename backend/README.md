# Care Compass backend

FastAPI backend for the elderly care coordination prototype.
**Phase 1:** application scaffolding, environment-based configuration, CORS,
SQLite + SQLAlchemy wiring and a health-check endpoint.
**Phase 2:** profiles/caregivers/doctors, the recurring-appointment agent,
the daily checklist with family reports, conversation storage, and
token-based authentication with role/access control.

> No AI, speech, LLM, email, push or background-scheduling features exist.
> The frontend (`../`) is untouched and does not call this API yet.

## Requirements

- Python **3.10+** (developed and tested on Python 3.12.10)
- pip (tested with pip 25.0.1)

## Installation

```bash
cd backend

# optional but recommended: isolated environment
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS / Linux

pip install -r requirements.txt
```

## Environment setup

Copy the example file and adjust values as needed:

```bash
copy .env.example .env        # Windows
cp .env.example .env          # macOS / Linux
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_NAME` | `Care Compass Backend` | Name shown in Swagger UI and `/health` |
| `APP_VERSION` | `0.1.0` | Version shown in Swagger UI and `/health` |
| `ENVIRONMENT` | `development` | Environment label (`development`, `test`, …) |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:5174` | Comma-separated frontend origins allowed by CORS |
| `DATABASE_URL` | `sqlite:///./care_compass.db` | SQLAlchemy database URL (SQLite for now) |
| `SECRET_KEY` | *(empty → random per start)* | HS256 signing key for auth tokens — set a stable value in `.env` for shared environments |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `720` | Access-token lifetime (default 12 h) |
| `TIMEZONE` | `Asia/Kolkata` | Default IANA timezone for new accounts and fallback for "today" computations; each user can override it |

`.env` is ignored by git (see `.gitignore`); `.env.example` is safe to commit.
**Never put API keys or credentials in the repository.**

## Timezone strategy

- **Instants** (`created_at`, `reported_at`, `doctor_responded_at`, …) are
  stored as naive **UTC** timestamps — always.
- **Stored dates** (`completed_date`, `target_date`, `day1_due_date`,
  `day3_due_date`) are plain local-date labels. They are **never converted or
  rewritten** when timezone settings change.
- **"Today"** (when a request omits a date) resolves through the **elderly
  profile owner's** IANA timezone (`users.timezone`), falling back to the
  `TIMEZONE` setting, then UTC. A caregiver in another zone therefore still
  sees the elderly person's local day.
- IANA names are validated with the standard-library `zoneinfo` (the `tzdata`
  package supplies the database on Windows). `Asia/Kolkata` works with no
  hardcoded offsets.
- New accounts default to **`Asia/Kolkata`** (`TIMEZONE` setting + column
  default, migration `6fde28833ae0`); **existing accounts keep whatever
  zone they already have** and no stored dates were changed. Changing a
  zone never rewrites stored dates — only future "today" computations use
  the new zone.
- The timezone is **owner-controlled**: linked caregivers may edit ordinary
  profile details but a `timezone` change from a non-owner is rejected
  (403).

## Database migrations (Alembic)

Schema changes go through Alembic migrations (source of truth):

```bash
# apply all migrations to the configured DATABASE_URL
alembic upgrade head

# show the current revision
alembic current

# create a new migration after changing app/models/*
alembic revision --autogenerate -m "describe your change"

# downgrade one step (if needed)
alembic downgrade -1
```

On a fresh dev database, `alembic upgrade head` creates every table; the app
startup also runs `Base.metadata.create_all()` as a convenience fallback for
tables that already exist (it never alters existing tables — use Alembic for
that).

## Running

All commands run from the `backend/` directory:

```bash
# development server with auto-reload
uvicorn app.main:app --reload

# production-style run
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

- API root / Swagger UI: <http://localhost:8000/docs>
- ReDoc: <http://localhost:8000/redoc>
- Health check: <http://localhost:8000/health>

All feature endpoints are prefixed with `/api/v1`. Private endpoints expect
`Authorization: Bearer <token>` (obtained from `POST /api/v1/auth/login`).

## Tests

```bash
pytest            # or: python -m pytest -v
```

Tests use a separate temporary SQLite database (created fresh per run in the
system temp directory by `tests/conftest.py`), so they never touch the
development database.

## Project structure

```
backend/
├── .env.example          # documented environment variables (committed)
├── .env                  # local settings (git-ignored)
├── .gitignore            # env, venv, caches, SQLite files
├── requirements.txt      # pinned-range dependencies
├── README.md
├── alembic.ini           # Alembic CLI configuration
├── alembic/              # migrations
│   └── versions/         # revision scripts (initial schema: 16330c61daaf,
│                         # users.timezone: 687b74f0ee52,
│                         # report snapshots: 62c5fbe93494,
│                         # default zone Asia/Kolkata: 6fde28833ae0)
├── app/
│   ├── main.py           # app factory, CORS, lifespan, error handling
│   ├── config.py         # pydantic-settings (env + .env)
│   ├── database.py       # SQLAlchemy engine, session factory, get_db
│   ├── security.py       # bcrypt password hashing + JWT helpers
│   ├── deps.py           # auth dependencies and profile access rules
│   ├── timezones.py      # IANA zone validation + local-day resolution
│   ├── routes/
│   │   ├── health.py     # GET /health
│   │   ├── auth.py       # register / login / me
│   │   ├── profiles.py   # elderly profiles, caregivers, doctors
│   │   ├── appointments.py # schedules, cycles, state transitions
│   │   ├── routines.py   # tasks, completions, daily reports
│   │   └── conversations.py # session/message storage
│   ├── schemas/          # Pydantic request/response models
│   ├── models/           # SQLAlchemy ORM models (13 tables)
│   └── services/         # business logic (auth, profiles, appointments,
│                         # routines, reports, conversations)
└── tests/
    ├── conftest.py       # temp test database + shared fixtures
    ├── helpers.py        # register/login/family helpers
    ├── test_health.py    # Phase 1: health, 404, CORS, /docs
    ├── test_auth.py      # registration, login, tokens, hashing
    ├── test_profiles.py  # profiles, links, doctors, access control
    ├── test_appointments.py # schedules + full state machine
    ├── test_tasks.py     # tasks, completion/undo, provisional reports
    ├── test_reports.py   # immutable snapshots, finalization, amendments
    ├── test_timezones.py # IANA validation, Asia/Kolkata default, stored dates
    ├── test_permissions.py # owner-only grants, timezone, security, scopes
    └── test_conversations.py # session/message storage, ownership
```

## API

### Health

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Liveness + database connectivity |

### Authentication (`/api/v1/auth`)

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/register` | Create an `elderly` or `caregiver` account (bcrypt-hashed password) |
| `POST` | `/login` | Exchange credentials for a Bearer token |
| `GET` | `/me` | Current authenticated user |

### Profiles (`/api/v1/profiles`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | *(root — `GET /api/v1/profiles`)* | **Profile discovery:** list every elderly profile the caller may access — the own profile for an elderly user, all linked profiles for a caregiver, an empty array when there are none (401 unauthenticated) |
| `POST` | `/elderly` | Register the caller's own elderly profile (elderly role) |
| `GET` | `/elderly/{id}` | Read a profile (owner or linked caregiver) |
| `PUT` | `/elderly/{id}` | Update a profile (owner or linked caregiver; **timezone changes are owner-only** — a caregiver gets 403) |
| `POST` | `/elderly/{id}/caregivers` | Link a caregiver account by email (**owner only** — a linked caregiver cannot grant access) |
| `GET` | `/elderly/{id}/caregivers` | List linked caregivers |
| `POST` | `/elderly/{id}/doctors` | Store a doctor contact |

### Appointments (`/api/v1/appointments`)

| Method | Path | Description |
| --- | --- | --- |
| `POST/GET` | `/schedules?elderly_profile_id=` | Create / list recurring schedules |
| `GET/PUT` | `/schedules/{id}` | Read / update a schedule |
| `POST` | `/cycles?elderly_profile_id=` | Start a cycle at Day 1 |
| `GET` | `/cycles?elderly_profile_id=` | Appointment history (newest first) |
| `GET` | `/cycles/{id}` | One cycle with its event log |
| `PUT` | `/cycles/{id}/dates` | Store appointment dates |
| `POST` | `/cycles/{id}/day3-due` | Day 1 → Day 3 transition |
| `POST` | `/cycles/{id}/answer` | Record Yes / No / no-answer |
| `POST` | `/cycles/{id}/reask` | Re-ask after no-answer or refusal |
| `POST` | `/cycles/{id}/await-reply` | Start waiting for the doctor |
| `POST` | `/cycles/{id}/doctor-reply` | Record the doctor's reply → confirms |
| `POST` | `/cycles/{id}/book-directly` | Booked directly by the family |
| `POST` | `/cycles/{id}/restart` | Start the next cycle at Day 1 |
| `POST` | `/cycles/{id}/nudge` | In-app family nudge record |

There is **no endpoint that marks a request as sent**: `request_status`
tracks `none` → `ready_to_send` after consent, while the `sent` value is
reserved for a future email-provider integration that may only set it after
confirmed delivery. Stage transitions and consent rules are unchanged.

Every cycle also carries a **truthful, frontend-compatible display status**
derived from persisted state:

| Field | Meaning |
| --- | --- |
| `display_status` | Machine key: `ready_to_send`, `not_sent`, `email_sent`, `confirmed`, `awaiting_doctor_reply`, `day1_reminder`, `day3_question`, `no_response`, `request_declined`, `booked_directly` |
| `display_label` | Human label — exactly **"Appointment request ready to send"** for a consented request; "Email sent" appears **only** if `request_status` is ever `sent` (provider-confirmed) |
| `email_sent` | `true` only when a provider confirmed delivery (always `false` in this phase) |

Consent (`consent`), email delivery (`request_status`) and doctor
confirmation (`stage == confirmed`) remain three separate states.

### Routines (`/api/v1/routines`)

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/tasks?elderly_profile_id=` | Create a daily task |
| `GET` | `/tasks?elderly_profile_id=&day=` | Day's checklist (default: the elderly owner's local day) |
| `PATCH` | `/tasks/{id}` | Edit a task |
| `DELETE` | `/tasks/{id}` | Delete a task (and its completion records) |
| `POST` | `/tasks/{id}/completions?day=` | Mark complete (self-reported, idempotent) |
| `DELETE` | `/tasks/{id}/completions?day=` | Undo a completion |
| `GET` | `/reports/{day}?elderly_profile_id=` | One date's report: frozen snapshot when finalized, otherwise provisional |
| `POST` | `/reports/finalize?elderly_profile_id=&day=` | Freeze a day's report into an immutable snapshot (201; 409 if already finalized) |
| `POST` | `/reports/{day}/amendments?elderly_profile_id=` | Append a correction note to a finalized report's history |
| `GET` | `/reports?elderly_profile_id=&start=&end=` | Previous daily reports list (`finalized` flag per date) |

**Report finalization (immutable snapshots).** Reports are provisional
(generated from current records) until explicitly finalized — there is no
background scheduler, so finalization is an authenticated action by the
owner or a linked caregiver. `day` defaults to the elderly person's local
today in their timezone. A finalized report is frozen into
`daily_report_snapshots`: task edits, renames, reschedules, deactivations
and deletions can never change it, tasks created after the date never
appear in it, and missed tasks stay listed as `not_reported`. Repeated
finalization returns 409 (never a silent overwrite); corrections are
appended to `daily_report_amendments` while the original snapshot stays
byte-identical (`content_hash` proves it).

### Conversations (`/api/v1/conversations`) — storage only

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/sessions` | Create a `companion` or `help` session |
| `GET` | `/sessions` | List own sessions with message counts |
| `GET` | `/sessions/{id}` | Session with full message history |
| `POST` | `/sessions/{id}/messages` | Store one message |
| `GET` | `/sessions/{id}/messages` | Stored history in order |

Interactive documentation is served by FastAPI at `/docs` (Swagger UI).
Unexpected errors return JSON `{"detail": "Internal server error"}` with a
logged stack trace; known errors use FastAPI's standard JSON `detail` format
(401/403/404/409/422 as appropriate).

See `../BACKEND_PHASE2_REPORT.md` for the full design, state-machine rules,
test results and known limitations,
`../BACKEND_PHASE2_REVIEW_REPORT.md` for the review corrections (email
status accuracy, timezone strategy, historical reports, caregiver
authorization), and `../BACKEND_FINAL_CORRECTIONS_REPORT.md` for the
immutable daily report snapshot implementation.
