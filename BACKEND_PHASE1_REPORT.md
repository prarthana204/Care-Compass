# Backend Phase 1 Report — Foundation

**Date:** 16 November 2026
**Scope:** FastAPI backend scaffolding only — configuration, CORS, database
wiring, folder structure, one health endpoint, tests and documentation.
The frontend was **not modified**; no AI, speech, LLM or notification features
were implemented (per the phase restrictions).

---

## 1. Folder structure created

```
backend/
├── .env.example          # documented environment variables (committed)
├── .env                  # local settings (git-ignored, created for dev)
├── .gitignore            # ignores .env, venvs, caches, *.db
├── requirements.txt      # runtime + test dependencies
├── README.md             # install / configure / run / test instructions
├── app/
│   ├── __init__.py
│   ├── main.py           # app factory, CORS, lifespan, global error handler
│   ├── config.py         # pydantic-settings (env vars + .env)
│   ├── database.py       # SQLAlchemy engine, session factory, get_db()
│   ├── routes/           # API routers
│   │   ├── __init__.py
│   │   └── health.py     # GET /health
│   ├── schemas/          # Pydantic request/response models
│   │   ├── __init__.py
│   │   └── health.py     # HealthResponse
│   ├── models/           # SQLAlchemy ORM models
│   │   ├── __init__.py
│   │   └── base.py       # declarative Base (no tables yet)
│   └── services/         # business logic (empty — reserved for later phases)
│       └── __init__.py
└── tests/
    ├── __init__.py
    ├── conftest.py       # test-database configuration (before app import)
    └── test_health.py    # 5 tests: health, 404, CORS allow/deny, /docs
```

Requested structure mapped to what was created: **API routes** →
`app/routes/`, **database models** → `app/models/`, **schemas** →
`app/schemas/`, **services** → `app/services/` (intentionally empty),
**configuration** → `app/config.py`, **database connection** →
`app/database.py`.

## 2. Technologies and dependencies used

| Technology | Role | Installed version |
| --- | --- | --- |
| Python | Runtime | 3.12.10 (system `python`; 3.14 also present but unused) |
| FastAPI | Web framework | 0.163.1 |
| Starlette | ASGI base (via FastAPI) | 1.10.0 |
| Uvicorn | ASGI server | 0.54.0 |
| SQLAlchemy | ORM / DB toolkit (2.0 style) | 2.1.8 |
| Pydantic | Request/response validation | 2.14.3 |
| pydantic-settings | Environment-based configuration | 2.16.3 |
| python-dotenv | `.env` file loading (used by pydantic-settings) | 1.2.4 |
| pytest | Test runner | 8.4.2 |
| httpx | Required by FastAPI's `TestClient` | 0.28.1 |

Dependencies are declared in `backend/requirements.txt` with bounded ranges
(`>=x,<y`). Installed inside an isolated virtual environment
(`backend/.venv`, git-ignored). **No new frontend dependencies were added.**

## 3. Files created and their purposes

| File | Purpose |
| --- | --- |
| `backend/app/main.py` | Application factory (`create_app()`): FastAPI instance with title/version/description from settings, CORS middleware, router registration, lifespan (startup table creation + engine disposal), and a catch-all exception handler that logs the stack trace and returns JSON `{"detail": "Internal server error"}` (500). |
| `backend/app/config.py` | `Settings` (pydantic-settings) reading `APP_NAME`, `APP_VERSION`, `ENVIRONMENT`, `CORS_ORIGINS`, `DATABASE_URL` from process env or `.env` (resolved relative to the backend directory, not the CWD). Exposes a cached `get_settings()` and a `cors_origins_list` property that splits the comma-separated origins. |
| `backend/app/database.py` | Creates the SQLAlchemy `engine` from `DATABASE_URL` (adds `check_same_thread=False` for SQLite), a `SessionLocal` factory, and the `get_db()` FastAPI dependency (yields a session, always closes it). |
| `backend/app/models/base.py` | Declarative `Base` for all future ORM models. Phase 1 defines no tables. |
| `backend/app/schemas/health.py` | `HealthResponse` Pydantic model (`status`, `app`, `version`, `environment`, `database`) with field descriptions — drives response validation and the OpenAPI schema. |
| `backend/app/routes/health.py` | `GET /health` router: runs `SELECT 1` through the request's DB session; returns 200 with the health body, or 503 `{"detail": "Database unavailable"}` if the round-trip fails. |
| `backend/app/services/__init__.py` | Reserved package for business logic (empty in Phase 1 — no fake services). |
| `backend/app/__init__.py`, `routes/__init__.py`, `schemas/__init__.py`, `models/__init__.py` | Package markers with short docstrings. |
| `backend/tests/conftest.py` | Sets `DATABASE_URL` to a temp-directory SQLite file and `ENVIRONMENT=test` **before** the app is imported, so tests never touch the dev database. |
| `backend/tests/test_health.py` | 5 tests (see §7). |
| `backend/requirements.txt` | Runtime + test dependencies with bounded ranges. |
| `backend/.env.example` | Every supported variable documented with defaults; safe to commit. |
| `backend/.env` | Local development values (no secrets); git-ignored. |
| `backend/.gitignore` | Ignores `.env`, `.venv/`, `__pycache__`, `.pytest_cache`, `*.db*`. |
| `backend/README.md` | Installation, environment table, run/test commands, structure, API table. |
| `BACKEND_PHASE1_REPORT.md` (repo root) | This report. |

**Total: 18 files under `backend/` + this report.** Nothing under `src/`,
`package.json`, or any other frontend file was touched in this phase
(`git status` shows only the pre-existing Phase 2/3 frontend changes plus the
new `backend/` directory).

## 4. Database setup details

- **Engine:** SQLAlchemy 2.x `create_engine()` built from `Settings.database_url`.
- **Development DB:** SQLite file `backend/care_compass.db` (created
  automatically on first connection; confirmed present after server start;
  ignored by git via `*.db`).
- **Sessions:** `sessionmaker` (`autoflush=False`, `expire_on_commit=False`);
  requests obtain sessions through the `get_db()` dependency, which closes
  them in `finally`.
- **Startup:** the FastAPI lifespan runs `Base.metadata.create_all(bind=engine)`
  — with no models in Phase 1 this creates no tables but verifies the
  connection (logged as "Database engine ready (sqlite:///…)").
- **SQLite specifics:** `connect_args={"check_same_thread": False}` so the
  dev server's thread pool can share the file safely.
- **Tests:** point at `sqlite:///<temp>/care_compass_test.db` via environment
  variable set in `tests/conftest.py` (environment variables override `.env`
  in pydantic-settings).
- **No ORM models/tables exist yet** — added in later phases.

## 5. API endpoints created

| Method | Path | Response | Notes |
| --- | --- | --- | --- |
| `GET` | `/health` | `200` → `{"status":"ok","app":"Care Compass Backend","version":"0.1.0","environment":"development","database":"ok"}` | Validated by `HealthResponse`; 503 if the DB round-trip fails |
| `GET` | `/docs` | `200` (Swagger UI, auto-generated OpenAPI) | FastAPI built-in; lists `/health` with its schema |
| `GET` | `/redoc` | `200` (ReDoc) | FastAPI built-in |
| `GET` | any unknown path | `404` → `{"detail":"Not Found"}` | FastAPI default JSON error format |

**CORS:** middleware allows only the origins in `CORS_ORIGINS`
(default `http://localhost:5173,http://localhost:5174` — the Vite dev
ports), all methods and headers, no credentials. Verified live: an allowed
origin receives `Access-Control-Allow-Origin: http://localhost:5173`, while
a preflight from `http://evil.example` is rejected with
"Disallowed CORS origin" (no ACAO header on the response).

## 6. Commands to install and run

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows; source .venv/bin/activate elsewhere
pip install -r requirements.txt
copy .env.example .env            # adjust values if needed

uvicorn app.main:app --reload     # dev server → http://localhost:8000/docs
pytest                            # run the test suite
```

## 7. Tests performed and actual results

### 7.1 Automated tests — `pytest` (Python 3.12.10, pytest 8.4.2)

| Test | Result |
| --- | --- |
| `test_health_returns_200_with_ok_status` (body: status/database/environment/app/version) | ✅ PASSED |
| `test_unknown_path_returns_json_404` | ✅ PASSED |
| `test_cors_allows_configured_frontend_origin` | ✅ PASSED |
| `test_cors_blocks_unconfigured_origin` | ✅ PASSED |
| `test_swagger_docs_are_available` | ✅ PASSED |

**Result: 5 passed, 0 failed, 1 warning, 1.36 s.**
The warning is an upstream deprecation notice from FastAPI's `testclient.py`
("Using `httpx` with `starlette.testclient` is deprecated; install
`httpx2`") — it comes from installed package code, not from project code, and
does not affect results.

### 7.2 Live server checks (uvicorn on `127.0.0.1:8000`)

| Check | Result |
| --- | --- |
| `GET /health` | ✅ `200` with the expected JSON body (shown in §5) |
| `GET /health` with `Origin: http://localhost:5173` | ✅ `Access-Control-Allow-Origin: http://localhost:5173` |
| `GET /docs` | ✅ `200`, page contains the app title |
| `GET /nope` | ✅ `404` |
| OPTIONS preflight from `http://evil.example` | ✅ rejected ("Disallowed CORS origin", no ACAO header) |
| Startup log | ✅ "Database engine ready (sqlite:///…)" — connection verified |
| SQLite file created | ✅ `backend/care_compass.db` exists after startup |

### 7.3 Not performed

- No load/stress testing, no migration tooling (not needed with zero tables).
- No HTTPS, authentication, or production-deployment testing (out of scope).
- Tested on this Windows machine only, in Chromium-adjacent HTTP clients
  (PowerShell `Invoke-WebRequest`) and pytest — no cross-platform runs.

## 8. Known limitations / unfinished work

1. **No domain endpoints yet** — only `/health`. Profiles, appointment
   cycles, tasks/reports, companion conversations, notifications and
   authentication are all future phases (see the backend-integration plan in
   `FRONTEND_QA_REPORT.md` §5).
2. **No ORM models/tables** — `Base` exists but defines nothing;
   `create_all()` is a no-op until models are added.
3. **`app/services/` is empty by design** — no placeholder or fake logic.
4. **SQLite only** — single-file database, fine for development; a
   production deployment would likely move to PostgreSQL (connection layer
   already abstracted behind `DATABASE_URL`).
5. **No authentication/authorization** — the API is open; CORS is the only
   protection. Must be added before any real data is stored.
6. **No database migrations** — Alembic will be needed once models appear.
7. **The frontend does not call the backend yet** — no API client exists in
   the React app (per the restriction not to modify the frontend).
8. **`.env` contains no secrets** (only local dev values); real secrets must
   never be committed — the file is git-ignored and `.gitignore` was verified
   with `git check-ignore`.
9. **Error handling covers the generic case** — a catch-all handler logs and
   returns a JSON 500; per-domain error taxonomies come with their features.
10. Tested with Python 3.12.10 on Windows; other Python versions/platforms
    were not exercised (code targets Python 3.10+).

---

**Phase 1 status: complete and ready for review.** Phase 2 has not been
started, as instructed.
