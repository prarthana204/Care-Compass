# Phase 3 Stage 1 — Profile and Setup Integration: Read-Only Inspection

**Project:** Care Compass — Elderly Care Coordordination Agent
**Date:** 20 December 2026
**Status:** ✅ Read-only inspection complete. **No project files were modified, created, deleted
or formatted** — this report is the only artifact created. Nothing was implemented; no endpoint
was assumed without reading its implementation.

**Method:** every endpoint, schema, model and service below was read directly from
`backend/app/routes/{profiles,appointments,auth}.py`, `backend/app/schemas/{profiles,appointments}.py`,
`backend/app/services/{profiles,appointments}.py`, `backend/app/models/{profile,appointment}.py`,
`backend/app/deps.py`, and every frontend claim from `src/api/*`, `src/auth/*`,
`src/state/AppState.tsx`, `src/data/*`, `src/features/{profiles,auth,appointments,dashboard,routine,companion}/*`.

**Stage 1 scope (per approved `PHASE3_INTEGRATION_AUDIT.md` §9):**
`GET/PUT /profiles/elderly/{id}`; schedule list/create/update; doctor create (with dedupe);
caregiver link-by-email (owner-only UI); Dashboard contacts + greeting from API;
`AppointmentSetupPage` split into per-block saves with 422 field mapping and partial-failure
toasts; hide timezone editing for caregivers (403-safe).
**Acceptance:** setup survives reload; caregiver cannot change timezone; invalid IANA zone shows
a field error; linking a non-existent caregiver email → 404 message.

---

## 1. Frontend findings

### 1.1 Stage 0 baseline already in place (verified working)

| Area | Files | State |
|---|---|---|
| API client | `src/api/client.ts` (Bearer, 10 s timeout, `ApiError`, global 401), `errors.ts` (`parseErrorBody` → `fieldErrors` keyed by last `loc` segment), `mappers.ts`, `types.ts` | Done (Stage 0) |
| Config | `src/config/env.ts` → `VITE_API_BASE_URL` direct access, fallback `http://127.0.0.1:8000`; `.env.development` | Done — **note: working tree currently has port `8001` (user's local change)** |
| Auth | `src/auth/AuthContext.tsx` (`status/user/login/register/logout`, `/me` bootstrap, global 401), `RouteGuard.tsx` | Done |
| Profile service | `src/api/profiles.ts` — **only** `fetchProfiles`, `fetchProfile`, `createOwnProfile`. Its own doc comment states: *"Profile editing (PUT), schedules, doctors and caregiver linking belong to later stages and are intentionally not wrapped here yet."* | Discovery only |
| Profile screen | `src/features/profiles/ProfilesPage.tsx` — `useProfiles()` hook (load/error/retry), `ProfileCard` (badge from `user.role === 'elderly'`), `CreateProfileCard` (owner-only create form) | Done |

### 1.2 Profile / caregiver / doctor / setup screens and their data sources

| Screen | Reads (current source) | Data source today |
|---|---|---|
| `features/profiles/ProfilesPage.tsx` | `fetchProfiles()` / `createOwnProfile()` | **Real API (Stage 0)** |
| `features/appointments/AppointmentSetupPage.tsx` | `profile, caregiver, doctor, schedule, saveSetup` from `useAppState()` | **Mock/in-memory** — one atomic `saveSetup()` → `setSetup()` (pure React state, lost on reload). Form fields: name/age/phone/address/notes · caregiver name/relationship/phone/email · doctor name/specialty/clinic/email/phone · schedule frequency/day/time/reason. **No timezone field exists.** Client validation: name required, caregiver phone required, doctor email required. |
| `features/dashboard/DashboardPage.tsx` | greeting `profile.name`, subtitle `DEMO_TODAY`, contact cards `caregiver.*` / `doctor.*` | **Mock/in-memory** (`useAppState()`), plus `SimulatedPill "Mock data"` |
| `features/appointments/AppointmentsPage.tsx` | setup summary card reads `profile, caregiver, doctor, schedule` (line 74–83) | **Mock/in-memory** (cycle too — Stage 4) |
| `features/companion/CompanionPage.tsx` | `profile, caregiver, doctor` (line 65) | Mock/in-memory |
| `features/companion/HelpModePage.tsx` | `caregiver` (line 58) | Mock/in-memory |
| `features/routine/RoutinePage.tsx` | `profile` (line 23) | Mock/in-memory |
| `features/routine/RoutineReportPage.tsx` | `profile` (line 26) | Mock/in-memory |

**Mock data inventory (setup scope):** `src/data/mockData.ts` exports `mockProfile`,
`mockCaregiver`, `mockDoctor`, `mockSchedule` — all four seed `AppState.setup` at mount
(`AppState.tsx` lines 61–66); `saveSetup` is `setSetup(values)` only. The file header in
`AppState.tsx` line 30 states: *"Everything below is in-memory demo state. Nothing is persisted
or sent anywhere."*

### 1.3 How Stage 0 auth + discovery are connected

- `App.tsx` provider order: `Language → Toast → Auth → AppState → BrowserRouter`; all app routes
  behind `RequireAuth` + `AppShell`; `/login`,`/register` behind `RedirectIfAuthenticated`.
- `AuthContext` exposes `{status, user, login, register, logout}`; `user.role` (`'elderly' |
  'caregiver'`) and `user.timezone` are available for owner-only UI decisions.
- `ProfilesPage` resolves profiles after login: elderly → own profile (0–1); caregiver → linked
  profiles; elderly without a profile gets the inline create card.
- **Ownership derivation:** `ElderlyProfileOut` contains **no owner flag** (verified in
  `serialize_profile`). Ownership is safely derivable: `list_profiles_for_user` returns an
  elderly user only their own profile (1:1), and `add_caregiver` only links accounts with
  `role == "caregiver"` — so for every profile the UI can see, `user.role === 'elderly'`
  ⟺ owner. (Same rule `ProfilesPage` already uses for its badge.)

### 1.4 Duplicate domain types (must be reconciled in Stage 1)

Two parallel type systems exist today:

| Type | `src/data/types.ts` (mock world) | `src/api/types.ts` (wire/domain world) |
|---|---|---|
| `ElderlyProfile` | `{name, age:number, phone, address, notes}` — no id/email/language/timezone/contacts | `ElderlyProfileDetail` `{id, name, email, language, timezone, age:number\|null, …, caregivers[], doctors[], createdAt}` |
| `CaregiverContact` | `{name, relationship, phone, email}` | `CaregiverContact` `{id, name, email, phone, relationship}` |
| `DoctorContact` | `{name, specialty, clinic, email, phone}` | `DoctorContact` `{id, …}` |
| `RecurringSchedule` | `{frequency, dayOfMonth, time, reason}` | *(no wire type yet)* |

`CaregiverContact`/`DoctorContact` **share names across both files** — a real collision hazard
when both are imported in one module. Stage 1 must converge on the API types (or alias them).

---

## 2. Backend API inventory (all verified by reading the implementations)

Legend: **B** = Bearer token; **B(access)** = Bearer + owner-or-linked-caregiver
(`get_accessible_profile` / `_require_profile_access`: 404 missing profile, 403 others);
**B(owner)** = additionally requires `profile.user_id == user.id`.

### 2.1 Profile endpoints — `backend/app/routes/profiles.py` (prefix `/api/v1/profiles`)

| # | Method & path | Request body | Response | Auth / errors |
|---|---|---|---|---|
| 1 | `GET ""` | — | `200 ElderlyProfileOut[]` (own for elderly, linked for caregiver, `[]` if none) | **B** — 401 |
| 2 | `POST "/elderly"` | `ElderlyProfileCreate {name? 1–120, age? 0–130, phone ≤40, address ≤255, notes ≤4000, language? en\|hi\|bn, timezone? IANA}` | `201 ElderlyProfileOut` | **B + elderly role** — 403 caregiver, 409 profile exists, 422 validation |
| 3 | `GET "/elderly/{profile_id}"` | — | `200 ElderlyProfileOut` | **B(access)** — 404 / 403 |
| 4 | `PUT "/elderly/{profile_id}"` | `ElderlyProfileUpdate` — **partial**; same fields as #2, all optional; `timezone` validated by `zoneinfo` (`_validate_timezone`) | `200 ElderlyProfileOut` | **B(access)**; **`timezone` from non-owner → 403** `"Timezone changes are controlled by the elderly profile owner"`; invalid IANA → **422**; unknown fields (`user_id`,`email`,`password`) not in schema → ignored, ownership/credentials untouchable |
| 5 | `POST "/elderly/{profile_id}/caregivers"` | `AddCaregiverRequest {caregiver_email: EmailStr, relationship ≤80 = ""}` | `201 Message {detail:"Caregiver linked to profile"}` | **B(owner)** — linked caregiver → **403**; unknown email or non-caregiver role → **404** `"No caregiver account found with that email"`; already linked → **409** |
| 6 | `GET "/elderly/{profile_id}/caregivers"` | — | `200 CaregiverSummary[] {id,name,email,phone,relationship}` | **B(access)** |
| 7 | `POST "/elderly/{profile_id}/doctors"` | `DoctorContactIn {name 1–120 **required**, specialty ≤120, clinic ≤160, email ≤255, phone ≤40}` | `201 DoctorContactOut {id,…}` | **B(access)** — **append-only, no dedupe, no PUT/DELETE, no list endpoint** (doctors arrive embedded in profile #1/#3) |

**How profile storage works:** `ElderlyProfile` is 1:1 with an elderly user
(`models/profile.py`: `user_id` unique FK). `name`, `language`, `timezone` live on the **users
row** and are mirrored into every profile response by `serialize_profile`; `age/phone/address/
notes` live on the profile row. `update_profile` routes fields accordingly
(`services/profiles.py` lines 49–65).

**How caregiver linking works:** `caregiver_links` (unique pair `uq_caregiver_profile`,
`relationship` free-text default `""`). Linking is **by email of an already-registered
caregiver account** — there is no invite, no account creation, no phone/name capture at link
time (those belong to the linked account and are read-only through this API).

### 2.2 Schedule endpoints — `backend/app/routes/appointments.py` (prefix `/api/v1/appointments`)

| # | Method & path | Request | Response | Auth / errors |
|---|---|---|---|---|
| 8 | `GET "/schedules?elderly_profile_id="` | query int | `200 ScheduleOut[]` (may be `[]`) | **B(access)** |
| 9 | `POST "/schedules?elderly_profile_id="` | `ScheduleIn {frequency ^monthly\|weekly$, day_of_month 1–28 (default 5, >28 rejected by validator), time TIME_PATTERN "HH:MM[ AM/PM]" default "10:30", reason ≤255}` | `201 ScheduleOut {id, elderly_profile_id, frequency, day_of_month, time, reason, created_at}` | **B(access)** — 422 on bad values |
| 10 | `GET "/schedules/{schedule_id}"` | — | `200 ScheduleOut` | **B(access)** |
| 11 | `PUT "/schedules/{schedule_id}"` | `ScheduleUpdate` — all four fields optional (partial) | `200 ScheduleOut` | **B(access)** |

**How schedules work:** `recurring_schedules` allows **N schedules per profile** (no unique
constraint — `models/appointment.py` lines 36–53); no DELETE endpoint. The frontend models
exactly **one** schedule → Stage 1 must pick-first semantics (see decision D5).

### 2.3 Auth endpoints (Stage 0, already consumed)

`POST /api/v1/auth/register` (201 `UserPublic`, 409 dup, 422), `POST /api/v1/auth/login`
(200 `TokenResponse`, 401 bad credentials), `GET /api/v1/auth/me` (200 `UserPublic`, 401).

### 2.4 Authorization summary for Stage 1 actions

| Action | Elderly owner | Linked caregiver | Stranger |
|---|---|---|---|
| Read profile / schedules / doctors / caregivers | ✅ | ✅ | 403 |
| PUT profile (non-timezone fields) | ✅ | ✅ | 403 |
| PUT profile **timezone** | ✅ | **403** | 403 |
| POST schedule / PUT schedule | ✅ | ✅ | 403 |
| POST doctor | ✅ | ✅ | 403 |
| POST caregiver link | ✅ | **403** | 403 |
| POST `/profiles/elderly` (create) | ✅ (once) | 403 | 403 |

---

## 3. Integration gap analysis

### 3.1 Existing compatible endpoints (Stage 1 needs nothing new to exist)

✅ `GET /profiles/elderly/{id}` (setup page load) · ✅ `PUT /profiles/elderly/{id}` (profile
block) · ✅ `GET/POST/PUT /appointments/schedules` (schedule block) · ✅ `POST .../doctors`
(doctor block) · ✅ `POST .../caregivers` (link-by-email, owner-only) · ✅ `GET .../caregivers`
(linked list display) · ✅ `GET /profiles` (resolve which profile id to use after login).
**All five audit Stage-1 operations are implemented server-side today.**

### 3.2 Frontend/backend data-shape mismatches

| # | Mismatch | Detail |
|---|---|---|
| M1 | Profile domain types | `data/types.ts ElderlyProfile` lacks `id/email/language/timezone/caregivers/doctors`; `age` is `number` vs wire `number \| null`. Consumers must move to `ElderlyProfileDetail`. |
| M2 | Duplicate type names | `CaregiverContact` / `DoctorContact` exist in both `data/types.ts` (no id) and `api/types.ts` (with id). |
| M3 | Schedule | `RecurringSchedule` (camelCase, no id) vs `ScheduleOut` (snake_case + `id`, `elderly_profile_id`, `created_at`); one-vs-many (§2.2). |
| M4 | Atomic save vs multi-write | The form is **one submit**; the backend needs up to **4 independent calls**: PUT profile + (POST or PUT) schedule + POST doctor + POST caregiver link. Partial failure is possible → per-block saves with per-block toasts (audit-mandated). |
| M5 | Caregiver block not writable as designed | Form edits caregiver **name/phone/email**; backend accepts only `{caregiver_email, relationship}` at link time. Name/phone belong to the linked account and have **no update endpoint** (audit G8). Email field must become "link by email"; name/phone become read-only display (decision D2). |
| M6 | Doctor append-only | Repeated saves create duplicate rows (audit R10). No PUT/DELETE. Needs client-side dedupe (decision D1). |
| M7 | Link response | `POST .../caregivers` returns `Message`, not the caregiver → must **refetch** the profile after a successful link. |
| M8 | Age coercion | Current form sends `Number(age) \|\| 0`; wire allows `null` and `0` is a legal-but-meaningless age. Mapper should omit/null empty age (decision D6). |
| M9 | Name update side effect | `PUT` `name` writes the **users row** → account name shown in the AppShell header (`AuthContext.user.name`) goes stale until next `/me` bootstrap. Refresh auth user after a name change (or accept until reload). |
| M10 | Error shapes | 422 → `detail[]` array; 401/403/404/409 → string `detail`. Already normalized by `parseErrorBody`/`describeApiError` — field errors must map `loc` last segment (`name`,`age`,`timezone`,`frequency`,`day_of_month`,`time`,`reason`,`caregiver_email`,`specialty`,…) onto form inputs. |
| M11 | Time format | `<input type="time">` yields `HH:MM` → matches backend `TIME_PATTERN` ✅. `day_of_month` clamped 1–28 on both sides ✅. |

### 3.3 Authorization / validation concerns

- **A1 (acceptance):** timezone must never be sent for caregivers → hide the control for
  non-owners (role-derived, §1.3); belt-and-braces: surface a permission toast if 403 occurs.
- **A2 (acceptance):** invalid IANA timezone → backend 422 → must render as a **field error**,
  not a generic toast. Requires a timezone input to exist (decision D3 — the acceptance
  criterion implies it; no UI field exists today).
- **A3 (acceptance):** unknown caregiver email → 404 message; already-linked → 409 message;
  link button must be **owner-only** (hidden from caregivers to avoid guaranteed 403).
- **A4:** `POST /profiles/elderly` remains elderly-only (already handled by `ProfilesPage`).
- **A5:** no owner flag in responses — derive from `user.role` (§1.3); do not hardcode profile ids.

### 3.4 Database / migration changes

**None required.** All tables/columns Stage 1 touches already exist: `elderly_profiles`,
`users` (name/language/timezone), `caregiver_links`, `doctor_contacts`, `recurring_schedules`
(13-table schema from Phase 2, unchanged since). No Alembic migration, no model change — for
the scoped Stage 1. (Optional endpoints in §4 would also need **no** migrations — only route/
service code.)

---

## 4. Missing endpoints, if any

| Endpoint | Needed for Stage 1 as scoped? | Notes |
|---|---|---|
| `PUT/DELETE /profiles/elderly/{id}/doctors/{doctor_id}` | **No** — optional (audit §7.2) | Would remove the need for client dedupe (D1). No migration. Deferred unless approved. |
| `PUT .../caregivers/{link_id}` (relationship edit) | **No** — optional | Relationship is settable at link time today. No migration. |
| Caregiver self-update of account name/phone | **No** — optional | Would make the caregiver block fully writable (M5). Account-level, not profile-level. No migration. |
| Owner flag on `ElderlyProfileOut` | **No** | Derivable from role (§1.3) — recommend not changing the Stage-0 contract. |
| List-doctors endpoint | **No** | Doctors are embedded in `ElderlyProfileOut`. |

**Conclusion: no endpoint is missing for the approved Stage 1 scope; the backend needs zero
changes unless you approve an optional endpoint from this table.**

---

## 5. Proposed implementation sequence

> Every step ends with `npm run typecheck` + `npm run lint` + `npm test` green; steps 1–2 also
> `npm run build`. Final step runs the backend suite (must stay **103 passed**) and live E2E.

**Step 1 — API layer: types, mappers, service functions (+ unit tests)**
- *Files:* `src/api/types.ts`, `src/api/mappers.ts`, `src/api/mappers.test.ts`,
  `src/api/profiles.ts`, **new** `src/api/schedules.ts`.
- *Endpoints wrapped:* `PUT /profiles/elderly/{id}`; `GET/POST/PUT /appointments/schedules`;
  `POST .../doctors`; `POST .../caregivers`; `GET .../caregivers`.
- *Additions:* `WireProfileUpdateRequest`, `WireScheduleIn/Update/Out`, `WireDoctorContactIn`,
  `WireAddCaregiverRequest`; mappers `toProfileUpdateBody` (omit unset; **null age**),
  `toSchedule`, `toScheduleCreateBody/UpdateBody`, `toDoctorCreateBody`,
  `toCaregiverLinkBody`.
- *Tests:* extend `mappers.test.ts` (≈8–10 new cases: partial-update omission, snake↔camel
  schedule, age-null, body builders).

**Step 2 — API-backed setup data source (replaces the mock seed)**
- *Files:* **new** `src/state/SetupDataContext.tsx` (name TBD — D4), `src/state/AppState.tsx`.
- *Behavior:* on authenticated mount resolve the profile via `fetchProfiles()` (elderly →
  first/own; caregiver → first linked; `[]` → explicit "no profile" state linking to
  `/profiles`), then `fetchProfile(id)` + `GET /schedules`; expose
  `{profile, caregivers, doctor[primary], schedule, loading, error, reload, mutations}` with
  `idle|loading|error|ready` states (reuse the `ProfilesPage.useProfiles` pattern — avoids the
  `set-state-in-effect` lint trap).
- *Tests:* typecheck/lint; no unit test needed for the provider (thin wiring).

**Step 3 — `AppointmentSetupPage` → per-block API saves (core of Stage 1)**
- *Files:* `src/features/appointments/AppointmentSetupPage.tsx`, `src/i18n/translations.ts`.
- *Behavior:* load into the form after data arrives (key the form by `profile.id`); split
  submit into per-block saves — **Profile block** → `PUT` (owner may include timezone;
  caregiver never sends it), **Schedule block** → `POST` when none exists else `PUT` first
  schedule id, **Doctor block** → `POST` with client-side dedupe (skip if identical to an
  existing `doctors[]` entry → "already saved" toast), **Caregiver block** → owner-only
  link-by-email `POST` + refetch (`M7`); 422 → inline field errors; 404/409 → block toasts;
  any failure → partial-failure toast, successful blocks still persist.
- *Endpoints:* #3, #4, #5, #7, #8–11 (§2).
- *Tests:* manual E2E of the 4 acceptance criteria; unit-test any extracted pure save-planner
  (e.g., "which schedule call is needed") if factored out.

**Step 4 — Dashboard contacts + greeting from API**
- *Files:* `src/features/dashboard/DashboardPage.tsx`.
- *Behavior:* greeting name from API profile; caregiver card from `caregivers[0]` (empty state
  when none); doctor card from `doctors[0]` (empty state); keep `DEMO_TODAY` subtitle and
  attention/records as-is (dates are **not** in Stage 1 scope — see D8). Drop the
  `mockOnly` pill only for the now-real contact cards (keep the page-level demo banner —
  routine/appointments on it are still mock).

**Step 5 — `AppointmentsPage` setup summary + remaining consumers switch source**
- *Files:* `src/features/appointments/AppointmentsPage.tsx` (setup card reads the new source;
  **cycle stays mock until Stage 4**), plus the four one-line hook swaps if D4 = option C:
  `RoutinePage.tsx`, `RoutineReportPage.tsx`, `CompanionPage.tsx`, `HelpModePage.tsx`
  (`useAppState()` → new source **only for `profile`/`caregiver`/`doctor`** — no routine,
  report or conversation behavior changes).

**Step 6 — Retire the setup mock seed**
- *Files:* `src/state/AppState.tsx` (remove `setup`, `saveSetup`, mock imports for the four
  entities), `src/data/mockData.ts` (retire `mockProfile/mockCaregiver/mockDoctor/mockSchedule`;
  **keep** `mockCycle/mockTasks/mockCompletions` for Stages 2/4), `src/data/types.ts`
  (retire/alias the four duplicate types per D4).

**Step 7 — Translations**
- *File:* `src/i18n/translations.ts` (en/hi/bn): per-block save/success/failure toasts,
  loading/error/retry, no-profile prompt, empty contacts, link-404/409 messages, permission
  (403) copy, "already saved" dedupe note.

**Step 8 — Verification (see §7)**

**Explicitly untouched:** auth/RouteGuard, backend code, appointment cycle logic, routine/
report/companion features (beyond the D4 hook swap), no AI/email/notifications/STT/TTS, no UI
redesign, no new dependencies, no migrations.

---

## 6. Exact files expected to change

**New (2 + tests):**
| File | Purpose |
|---|---|
| `src/api/schedules.ts` | schedule list/create/update calls |
| `src/state/SetupDataContext.tsx` | API-backed profile/contacts/schedule provider (final name per D4) |
| `src/api/mappers.test.ts` *(extend)*, optionally `src/state/*.test.ts` | unit tests |

**Modified:**
| File | Change |
|---|---|
| `src/api/types.ts` | wire types for update/schedule/doctor/link |
| `src/api/mappers.ts` | 5–6 new mappers (+ tests) |
| `src/api/profiles.ts` | `updateProfile`, `linkCaregiver`, `addDoctor`, `fetchCaregivers` |
| `src/features/appointments/AppointmentSetupPage.tsx` | API load, per-block saves, 422 mapping, owner-only link UI, timezone field (D3) |
| `src/features/dashboard/DashboardPage.tsx` | greeting + contacts from API, empty states |
| `src/features/appointments/AppointmentsPage.tsx` | setup summary source (cycle unchanged) |
| `src/state/AppState.tsx` | remove setup values/`saveSetup`/mock seeds |
| `src/data/mockData.ts` | retire the 4 setup mocks only |
| `src/data/types.ts` | retire/alias duplicate setup types |
| `src/i18n/translations.ts` | new keys × 3 languages |
| `RoutinePage.tsx`, `RoutineReportPage.tsx`, `CompanionPage.tsx`, `HelpModePage.tsx` | **only if D4 = option C:** one-line source swap for `profile`/`caregiver`/`doctor` |
| `src/features/profiles/ProfilesPage.tsx` | optional minor cross-link only |

**Backend:** **no files** (unless an optional §4 endpoint is approved).
**Untouched:** `src/auth/*`, `src/api/client.ts|errors.ts|auth.ts`, `App.tsx`, `AppShell.tsx`
(header already correct), `vite.config.ts`, `package.json` (no new deps), all backend code.

---

## 7. Testing strategy

1. **Frontend unit (existing harness, `node --test`):** extend `src/api/mappers.test.ts` —
   partial-update body (fields omitted, age null), schedule wire→domain + create/update bodies,
   doctor create body, caregiver link body, `toProfile` unchanged regression. Target: all
   existing 25 tests stay green + ≈8–10 new.
2. **Type system gates:** `npm run typecheck`, `npm run lint` (0 warnings), `npm run build`.
3. **Backend regression:** `cd backend && .\.venv\Scripts\python.exe -m pytest -q` → must stay
   **103 passed** (no backend changes are planned; a red suite means accidental drift).
4. **Live contract smoke (temp script, not committed — same approach as Stage 0):** against
   `uvicorn` — `PUT` profile as owner (200) and as caregiver with `timezone` (403), invalid
   IANA (422 array), `POST` schedule then `GET` list then `PUT` schedule (201/200/200),
   `POST` doctor twice with identical payload (two 201s → proves why client dedupe is needed),
   link unknown email (404), link twice (409), link by caregiver (403), no token (401).
5. **Manual E2E acceptance (audit §Stage 1):**
   - setup survives reload (profile + schedule + doctor + link persisted after refresh);
   - caregiver cannot change timezone (control hidden; direct PUT → 403);
   - invalid IANA zone → field error under the timezone input;
   - link non-existent caregiver email → 404 message in the block;
   - plus Stage 0 regression: register/login both roles, session restore, logout, `/profiles`
     discovery empty state.
6. **Honesty check:** no new UI copy may claim email/AI/notifications; dashboard `mockOnly`
   pills removed only where data became real.

---

## 8. Questions and decisions requiring approval

| # | Decision | Recommendation | Why it needs approval |
|---|---|---|---|
| **D1** | **Doctor dedupe:** (a) client-side skip-if-identical (audit R10), (b) backend dedupe in `add_doctor`, (c) add `PUT/DELETE` doctor endpoints | **(a) client-side** — no backend change, no migration | (b)/(c) touch backend contract (needs explicit approval per scope) |
| **D2** | **Caregiver block redesign:** current form edits name/phone/email; API supports only link-by-email + relationship | **Convert block to:** read-only list of linked caregivers + owner-only "link a caregiver" form (email + relationship). Removes editable name/phone fields | This changes existing form fields — the "no UI redesign" rule needs a scoped exception (the fields are unwritable via any endpoint) |
| **D3** | **Timezone field:** no timezone input exists today, but acceptance requires "invalid IANA → field error" and "hide from caregivers" | **Add** an owner-only timezone field to the profile block (prefilled from `user.timezone`/profile; 422 → field error; hidden for caregivers) | Adds a new form control (small, additive — but a UI change) |
| **D4** | **Where does API setup data live?** (A) new `SetupDataContext` + migrate all 7 consumers (incl. 4 one-line swaps in routine/companion pages); (B) load API data *into* AppState (zero consumer changes, but AppState becomes mixed demo/real and its "nothing is persisted" docstring turns false); (C) keep mock seed, API only on setup page (rejected: dashboard would show mock contacts behind real saved data) | **(A)** — cleanest; each later stage starts from real data; the 4 out-of-stage swaps are source-only, no feature work | Option A touches 4 files outside the literal Stage 1 page list (routine/companion) — confirm that's acceptable; option B is the low-churn alternative |
| **D5** | **One-vs-many schedules:** backend allows N; UI models 1 | **Pick-first:** `GET` list → empty ⇒ `POST`, else `PUT schedules[0]`; no multi-schedule UI | If you want multi-schedule support, it's a UI scope increase |
| **D6** | **Empty age** currently sends `0` | **Omit `age`** from PUT when the field is empty (wire allows `null`) | Changes save semantics slightly (0 vs "unset") |
| **D7** | **Elderly user with no profile opening Dashboard/Setup** | Banner + link to `/profiles` to create first (reuses Stage 0 flow) vs inline create form on the setup page | Affects first-run UX |
| **D8** | **Dashboard date/attention still `DEMO_TODAY`/hardcoded** | **Defer** — audit Stage 1 lists only contacts + greeting; real dates belong to Stages 2/6 (G10) | Confirm deferral so Stage 1 doesn't creep |
| **D9** | **`.env.development` currently points to port `8001`** (your working-tree change) | Confirm the backend port to run for Stage 1 testing (`8001` vs revert to `8000`) | Manual-test instructions depend on it |
| **D10** | Optional backend endpoints (§4: doctor PUT/DELETE, relationship edit, caregiver account self-update) | **Defer all** — not required by acceptance | Approving any = backend code change in Stage 1 |

---

**End of inspection. No implementation has been performed. Awaiting your review — I will not
begin Stage 1 until explicitly instructed.**
