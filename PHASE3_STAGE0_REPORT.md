# Phase 3 Stage 0 Report — Backend Profile Discovery + Frontend API/Auth Foundation

**Date:** 2026-12-17
**Status:** Complete — pending review before Stage 1.

Stage 0 closes the single blocking audit gap (G3: `GET /api/v1/profiles` missing) and lays the
frontend foundation every later stage will build on: a typed API client, real authentication with
session restore, and role-aware profile discovery. No appointments, tasks, reports, companion,
AI, or notification work was started.

---

## 1. Files created and modified

### Backend (modified only — no new files)

| File | Change |
|---|---|
| `backend/app/routes/profiles.py` | Added `GET ""` list endpoint (`response_model=list[ElderlyProfileOut]`), updated module docstring |
| `backend/app/services/profiles.py` | Added `list_profiles_for_user` (union query: own profile OR linked via `caregiver_links`), updated module docstring |
| `backend/tests/test_profiles.py` | Added 7 discovery/authorization tests (file now 23 tests) |
| `backend/README.md` | Profiles endpoint table: added the new endpoint row |

### Frontend — created

| File | Purpose |
|---|---|
| `.env.development` | `VITE_API_BASE_URL=http://127.0.0.1:8000` (no hardcoded port anywhere) |
| `src/config/env.ts` | Reads/validates `VITE_API_BASE_URL` with a safe default |
| `src/api/types.ts` | Wire (snake_case) + domain (camelCase) TypeScript types for auth and profiles |
| `src/api/errors.ts` | `ApiError`, `parseErrorBody` (422 array → field errors), `networkError`, `describeApiError` (status → localized key) |
| `src/api/mappers.ts` | Pure snake_case↔camelCase converters with tests |
| `src/api/client.ts` | Central `fetch` wrapper: base URL, JSON, 10 s timeout, `Authorization: Bearer` attach, normalized errors, global 401 hook |
| `src/api/auth.ts` | `register`, `login`, `me` |
| `src/api/profiles.ts` | `fetchProfiles`, `createOwnProfile` |
| `src/api/errors.test.ts` | 7 unit tests for the error contract |
| `src/api/mappers.test.ts` | 8 unit tests for the mappers |
| `src/auth/AuthContext.tsx` | Session bootstrap via `GET /auth/me`, login/register/logout, global expired-JWT handling |
| `src/auth/RouteGuard.tsx` | `RequireAuth` (protected routes) and `RedirectIfAuthenticated` (`/login`, `/register`) |
| `src/features/auth/AuthScreen.tsx` | Shared two-panel shell for login/register (reuses design system) |
| `src/features/auth/LoginPage.tsx` | Sign-in form |
| `src/features/auth/RegisterPage.tsx` | Registration form (name, email, password, role, language = current UI language) |
| `src/features/profiles/ProfilesPage.tsx` | Profile discovery page: list, empty states, own-profile create form |

### Frontend — modified

| File | Change |
|---|---|
| `src/App.tsx` | Provider order (Language → Toast → Auth → AppState → BrowserRouter); `/login`, `/register` behind `RedirectIfAuthenticated`; all app routes behind `RequireAuth` + `AppShell`; new `profiles` route |
| `src/components/layout/AppShell.tsx` | Header: profiles link (user name on xl+) + **Sign out** button; footer demo banner ("nothing is saved online") hidden on `/profiles`, the one screen with real writes |
| `src/components/ui/Field.tsx` | `TextField` gained optional `name` / `autoComplete` props (additive, backwards-compatible) |
| `src/i18n/translations.ts` | ~50 new keys × 3 languages (en/hi/bn): `auth.*`, `profiles.*`, `api.err*`, `common.loading/retry`, `nav.profiles` |
| `package.json` | `test` script → `node --test "src/**/*.test.ts"` (Node 26 glob support; **no new dependencies**) |

---

## 2. Backend changes

### New endpoint: `GET /api/v1/profiles`

- **Route:** `backend/app/routes/profiles.py` — `@router.get("", response_model=list[ElderlyProfileOut])`,
  authenticated via the existing `get_current_user` dependency.
- **Service:** `backend/app/services/profiles.py::list_profiles_for_user(db, user)` — a single query:
  - **elderly user** → their own profile (`ElderlyProfile.owner_user_id == user.id`), or `[]` if none;
  - **caregiver** → every profile joined through `caregiver_links` where `caregiver_user_id == user.id`,
    ordered by `id`; `[]` when there are no links;
  - **any other caller's data can never appear** — authorization is structural (the query only ever
    selects rows the caller owns or is linked to), not filtered after the fact.
- **Serialization:** reuses the existing `serialize_profile` helper, so the response shape is exactly
  `ElderlyProfileOut` — no new schema, no contract drift.
- **Authorization outcomes:** 401 without/with invalid JWT (existing `get_current_user` behavior);
  200 with the correct array otherwise. No role can see profiles outside its access; unlinked
  caregivers get `[]`, never 403 (the list itself is not an error).
- **No migrations.** No changes to any other endpoint. `backend/README.md` documents the new row.

---

## 3. Frontend architecture

```
src/
├── config/env.ts            # VITE_API_BASE_URL (single source of truth)
├── api/
│   ├── client.ts            # fetch wrapper: base URL, Bearer, timeout, ApiError, global-401 hook
│   ├── errors.ts            # ApiError + parseErrorBody + describeApiError (pure, unit-tested)
│   ├── mappers.ts           # snake_case ↔ camelCase (pure, unit-tested)
│   ├── types.ts             # wire types + domain types
│   ├── auth.ts              # register / login / me
│   ├── profiles.ts          # fetchProfiles / createOwnProfile
│   └── *.test.ts            # node:test suites
├── auth/
│   ├── AuthContext.tsx      # session state: status, user, login/register/logout, bootstrap
│   └── RouteGuard.tsx       # RequireAuth / RedirectIfAuthenticated
└── features/
    ├── auth/                # AuthScreen + LoginPage + RegisterPage
    └── profiles/            # ProfilesPage (list, empty states, create form)
```

Principles:

- **One request path.** Every network call goes through `src/api/client.ts` — headers, timeout,
  error normalization and the global 401 hook live in exactly one place.
- **Contract fidelity.** Wire types mirror the Pydantic schemas field-for-field (snake_case);
  components consume camelCase domain types produced only by `mappers.ts`. Nothing else converts.
- **Errors.** `parseErrorBody` normalizes the backend contract — `401/403/404/409` string
  `detail` → message; `422` `detail` array → joined message + `fieldErrors` keyed by the last
  `loc` segment; non-JSON → status-based fallback; fetch failure → `status 0` network error.
  `describeApiError` maps statuses to `api.err*` translation keys (pages pre-map login
  401 → `auth.errInvalid`, register 409 → `auth.errEmailTaken`).
- **Config.** `VITE_API_BASE_URL` via `src/config/env.ts` (default `http://127.0.0.1:8000`);
  `.env.development` committed (`.gitignore` only ignores `*.local`). No port is hardcoded.
- **Storage.** JWT in `localStorage` under key **`care-token`**.

---

## 4. Auth flow

1. **Boot** — `AuthContext` reads `care-token`; if present it calls `GET /api/v1/auth/me`
   to validate it (`status: 'loading'` until resolved, initialized lazily to avoid
   state-in-effect warnings).
2. **Register** — `POST /api/v1/auth/register` (role + name + email + password + current UI
   language), then **auto-login** with the same credentials (register returns no token), then
   navigate to `/profiles`.
3. **Login** — `POST /api/v1/auth/login` → `TokenResponse { access_token, token_type, user }`;
   token stored, user in context. If the user was bounced from a protected route, they return to
   it (`state.from`); otherwise → `/profiles`.
4. **Session restore** — a page refresh re-runs step 1; the user stays where they were.
5. **Logout** — client-side token discard + "You are signed out." toast → `/login`.
6. **Global expired/invalid JWT** — any request through `client.ts` that returns **401 while a
   Bearer token was attached** triggers one global handler: token cleared, user → anonymous,
   toast **"Your session has ended. Please sign in again."**, redirect to `/login`. A 401 for a
   *failed login attempt* (no token attached) never triggers it. A stale token discovered during
   boot redirect silenty (no misleading toast).
7. **Route protection** — `RequireAuth` wraps every app route (unauthenticated → `/login`);
   `RedirectIfAuthenticated` wraps `/login` and `/register` (authenticated → `/profiles`).
   Role awareness is structural: caregivers never see the elderly "create profile" form, and
   `/profiles` renders per-role subtitles and badges.

---

## 5. Profile discovery

- **Elderly user** → `GET /api/v1/profiles` returns their own profile → rendered as a card with
  the **"Your profile"** badge (info tone), plus a `Family caregivers` / `Doctors` list from the
  payload. If they have **no profile yet**, a minimal create form is shown (existing
  `POST /api/v1/profiles/elderly` contract; prefilled name from the account; `409` on create →
  refetch instead of duplicating).
- **Caregiver** → the same endpoint returns **linked profiles** → cards with the **"Linked
  profile"** badge (neutral tone) and the relationship from `caregivers[].relationship`.
- **No links** → explicit empty state: **"No linked profiles yet"** + explanation, no create form,
  no fabricated data.
- **No assumed IDs, no mock data** — the only profile ID the UI ever uses comes from the API
  response of this endpoint.

---

## 6. API request/response details (as verified live)

Base URL: `http://127.0.0.1:8000` (from `VITE_API_BASE_URL`).

### `GET /api/v1/profiles` (new)

```
Authorization: Bearer <jwt>

200 → [ { "id": 10,
          "name": "UI Test Elder",
          "email": "ui-elder-stage0@example.com",
          "language": "en",
          "timezone": "Asia/Kolkata",
          "age": 78,
          "phone": "9876543210",
          "address": "",
          "notes": "",
          "caregivers": [ { "id": 27, "name": "UI Test Carer",
                            "email": "ui-carer-stage0@example.com",
                            "phone": "", "relationship": "daughter" } ],
          "doctors": [],
          "created_at": "2026-12-17T13:30:18.455026" } ]

401 → { "detail": "Not authenticated" }     (missing/invalid token)
```

- elderly → own profile (0–1 items); caregiver → all linked profiles (0..n, ordered by id);
  no links → `200 []`.

### Existing endpoints used by Stage 0 (unchanged contracts)

| Endpoint | Request | Success | Errors |
|---|---|---|---|
| `POST /api/v1/auth/register` | `{ email, password, name, role: "elderly"\|"caregiver", language: "en"\|"hi"\|"bn", phone? }` | `201` `UserPublic { id, email, name, role, language, phone, timezone }` | `409` email taken, `422` validation |
| `POST /api/v1/auth/login` | `{ email, password }` | `200` `{ access_token, token_type: "bearer", user: UserPublic }` | `401` `{ "detail": "Incorrect email or password" }`, `422` |
| `GET /api/v1/auth/me` | Bearer token | `200` `UserPublic` | `401` `{ "detail": "Not authenticated" }` |
| `POST /api/v1/profiles/elderly` | `{ name?, age?, phone?, address?, notes?, language?, timezone? }` (elderly only) | `201` `ElderlyProfileOut` | `401`, `403` (caregiver), `409` already exists, `422` |
| `GET /health` | — | `200` `{ status, app, version, environment, database }` | — |

---

## 7. Testing

| Gate | Result |
|---|---|
| Backend pytest (full suite) | **103 passed** (96 existing + 7 new), 1 known upstream Starlette/httpx warning |
| Backend `test_profiles.py` | 23 passed (16 existing + 7 new: own profile, elderly-without-profile `[]`, linked, multiple links, unlinked `[]`, 401s, no cross-family leak) |
| Frontend `npm run typecheck` | ✓ clean |
| Frontend `npm run lint` | ✓ 0 warnings |
| Frontend `npm test` | **25 passed** (10 existing + 7 error-contract + 8 mapper tests) |
| Frontend `npm run build` | ✓ 442.68 kB js (126.41 kB gzip) |
| Live API smoke (httpx, 21 checks) | **21/21** — covers all 9 required scenarios + 422/409 contracts + `/health` |
| Browser E2E (dev servers + real accounts) | **All 9 scenarios verified** (below) |

Browser-verified scenarios:

1. ✅ Elderly register → auto-login → `/profiles`; later login with same credentials.
2. ✅ Caregiver register → auto-login → `/profiles`.
3. ✅ Session restore after full page refresh (profile card still rendered, no login bounce).
4. ✅ Logout → token discarded, `/login`, "You are signed out." toast.
5. ✅ Invalid credentials → 401 → "Incorrect email or password." banner (stays on `/login`).
6. ✅ Elderly sees own profile ("Your profile" badge, real API fields).
7. ✅ Linked caregiver sees the linked profile ("Linked profile" badge, relationship shown).
8. ✅ Caregiver with no links → "No linked profiles yet" empty state, no create form.
9. ✅ Unauthenticated request → 401; protected route → redirected to `/login`.

Additional JWT-handling checks: corrupted token on refresh → token cleared + `/login`, **no**
misleading toast; corrupted token mid-session → 401 → "Your session has ended. Please sign in
again." toast + `/login`.

Honesty check: the footer demo banner ("nothing is … saved online") is now hidden on `/profiles`,
the one screen where writes are real; it still shows on all mock screens.

---

## 8. Limitations

- **Stage 0 only.** Appointments, tasks, reports, companion, AI/LLM/STT/TTS, email and
  notifications are untouched; all existing mock/demo screens and data remain as-is until Stage 6.
- **Footer demo banner** is toggled by a single `pathname === '/profiles'` check in `AppShell`;
  as more pages go live in later stages this condition must grow (or be inverted in Stage 6).
- **SQLite only**, tests use `create_all` (no migration runs in tests); bcrypt cost 12; `tzdata`
  required on Windows; one upstream Starlette/httpx warning in the backend suite.
- **JWT expiry is server-configured**; the client only reacts to 401s (no proactive timer/refresh).
- **Password change / forgot-password** flows do not exist (backend has no such endpoint yet).
- **Profile editing** is out of Stage 0 (create + read only); update endpoints exist on the backend
  but no UI is wired yet — that belongs to a later stage.
- Browser screenshots were unavailable in this environment; verification used accessibility
  snapshots of the live DOM.

---

## 9. Manual test instructions

```powershell
# Terminal 1 — backend (from backend/)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# Terminal 2 — frontend (from repo root)
npm install        # first time only
npm run dev        # → http://localhost:5173
```

Then in the browser:

1. Open `http://localhost:5173` → redirected to `/login` (anonymous).
2. **Register** an elderly account ("Create one" → name/email/password → "An elderly person") →
   lands on `/profiles` with the "Create your profile" form.
3. Create the profile (age, phone) → toast "Profile created." → card with **"Your profile"** badge.
4. **Refresh** the page → still signed in, card reappears (session restore).
5. **Sign out** → `/login` + toast. Sign in again with the same credentials → back to `/profiles`.
6. Sign in with a wrong password → "Incorrect email or password." banner.
7. Sign out, register a **caregiver** account → `/profiles` shows "No linked profiles yet".
8. Link the caregiver to the elderly profile (backend):
   ```powershell
   # from backend/ — adjust emails/passwords to your test accounts
   .\.venv\Scripts\python.exe -c "import httpx; c=httpx.Client(base_url='http://127.0.0.1:8000'); r=c.post('/api/v1/auth/login', json={'email':'ELDER_EMAIL','password':'ELDER_PASSWORD'}); h={'Authorization':'Bearer '+r.json()['access_token']}; p=c.get('/api/v1/profiles', headers=h).json()[0]; print(c.post(f\"/api/v1/profiles/elderly/{p['id']}/caregivers\", headers=h, json={'caregiver_email':'CARER_EMAIL','relationship':'daughter'})) "
   ```
9. Reload the caregiver's browser session → the linked profile card appears with the
   **"Linked profile"** badge.
10. Corrupt the token (`localStorage.setItem('care-token','x')`) and refresh → clean redirect to
    `/login`; repeat while signed in and navigate to Profiles mid-session → session-expired toast.

---

**End of Stage 0. Stopping here for review before Stage 1.**
