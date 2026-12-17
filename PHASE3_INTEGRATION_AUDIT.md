# Phase 3 — Stage 1: Frontend–Backend Integration Audit

**Project:** Care Compass — Elderly Care Coordination Agent
**Date:** 17 December 2026
**Status:** ✅ Read-only audit complete. **No files were modified** — this report is the only
artifact created. No code was implemented; API contracts were not changed.

**Method:** every claim below was read directly from source — all 33 files under `src/`
(pages, state, i18n, mock data, config) and the backend routers, services, Pydantic schemas,
models, dependencies and error handlers (`backend/app/**`). No endpoint name or payload in
this document was assumed.

---

## 1. Frontend architecture summary

### 1.1 Stack and tooling

| Item | Value |
| --- | --- |
| Framework | React 19.3 + TypeScript ~7.0 |
| Build | Vite 8.3 (`vite.config.ts`: react + tailwindcss plugins only — **no dev proxy**) |
| Styling | Tailwind CSS 4.3 (utility classes inline in JSX) |
| Routing | react-router-dom 7.18 (`BrowserRouter`, nested routes under `AppShell`) |
| Icons | lucide-react |
| Lint | oxlint (`npm run lint`) |
| Tests | `npm test` → `node --test src/data/cycleTransitions.test.ts` (one file, node:test) |
| API client | **None** — no `fetch`, no axios, no service files anywhere in `src/` |
| Secrets | **None present** — only `import.meta.env.DEV` is read (console guards) |

### 1.2 Routes (`src/App.tsx`)

| Route | Page component | Purpose |
| --- | --- | --- |
| `/` | `features/dashboard/DashboardPage` | Greeting, attention list, feature cards, contacts, progress strip |
| `/appointments` | `features/appointments/AppointmentsPage` | Setup summary, cycle stage machine, timeline, agent log, mock records, email-draft modal |
| `/appointments/setup` | `features/appointments/AppointmentSetupPage` | One big form: elderly + caregiver + doctor + schedule |
| `/routine` | `features/routine/RoutinePage` | Today's checklist with Mark done / Undo |
| `/routine/tasks` | `features/routine/TaskManagerPage` | Task CRUD (add/edit/delete modal) |
| `/routine/report` | `features/routine/RoutineReportPage` | Daily family report (computed in memory) |
| `/companion/talk` | `features/companion/CompanionPage` | Voice-companion chat (keyword intent → canned replies) |
| `/companion/help` | `features/companion/HelpModePage` | Safety-first help mode (topic buttons + canned replies) |
| `*` | `NotFoundPage` | 404 |

Provider tree: `LanguageProvider → ToastProvider → AppStateProvider → BrowserRouter`.

### 1.3 State management

Single context `useAppState()` (`src/state/AppState.tsx`), explicitly commented
*"Everything below is in-memory demo state. Nothing is persisted or sent anywhere."*

```
SetupValues { profile, caregiver, doctor, schedule }   ← seeded from mockData.ts
cycle: AppointmentCycle                                ← mockCycle (stage day1Reminder)
tasks: DailyTask[]                                     ← mockTasks (7 tasks)
completions: Record<taskId, ISO-string>                ← mockCompletions (3 done)
```

Mutations are pure `setState`: `saveSetup`, `setCycleStage` (guarded client-side by
`VALID_TRANSITIONS` in `data/cycleTransitions.ts` and appends i18n-keyed log entries),
`nudgeCaregiver`, `restartCycle`, `addTask`/`updateTask`/`removeTask`,
`toggleCompletion`, `resetDay`.

Chat state lives **inside** `CompanionPage`/`HelpModePage` component state (messages,
draft, listening, ended) — lost on reload.

### 1.4 Mock data and hardcoded values (must be replaced)

| Source | Content | Used by |
| --- | --- | --- |
| `data/mockData.ts` | `mockProfile`, `mockCaregiver`, `mockDoctor`, `mockSchedule`, `mockCycle` (incl. full **email draft**), `mockAppointmentRecords` (4 records), `mockTasks` (7), `mockCompletions` | AppState seed; AppointmentsPage imports `mockAppointmentRecords` directly |
| `config/app.ts` | Fixed demo dates: `DEMO_TODAY` = Sunday 1 Nov 2026, `DEMO_VISIT_DATE_LABEL` = 5 Nov 2026 10:30, `DEMO_KEY_DATES`, dental/past-visit labels — *"Nothing reads the real system clock for display"* | Dashboard, AppointmentsPage, RoutineReportPage, AppState reply text |
| `i18n/translations.ts` | en/hi/bn dictionary (75 KB). Truthfulness-relevant strings: `'ap.stageYesTitle': 'Request email sent (simulated)'`, `'ap.status.requested': 'Request sent — not confirmed'`, `'common.mockOnly': 'Mock data'`, `'common.simulated': 'Simulated'` | everywhere |
| `features/companion/CompanionPage` | Keyword intent table + canned reply keys (`cp.reply.*`), fake mic: 1.6 s timer → random phrase | Talk mode |
| `features/companion/HelpModePage` | Keyword intent table + canned safety replies (`hp.reply.*`) | Help mode |

### 1.5 Local storage

Exactly one key: `care-demo-language` (UI language, `LanguageContext.tsx`). No user data,
no tokens, no cached API responses.

### 1.6 Existing appointment workflow (client-side)

`VALID_TRANSITIONS` (`data/cycleTransitions.ts`) — identical stage names to the backend:

| From | Allowed to |
| --- | --- |
| `day1Reminder` | `day3Question`, `bookedDirectly` |
| `day3Question` | `requestSent`, `requestDeclined`, `elderlyNoResponse`, `bookedDirectly` |
| `elderlyNoResponse` | `day3Question`, `requestSent`, `requestDeclined`, `bookedDirectly` |
| `requestDeclined` | `day3Question`, `bookedDirectly` |
| `requestSent` | `awaitingDoctorReply`, `confirmed` |
| `awaitingDoctorReply` | `confirmed` |
| `confirmed` | `day1Reminder` |
| `bookedDirectly` | `day1Reminder` |

`AppointmentsPage` maps each stage to buttons (view draft, record booking, no booking yet,
Yes/No/No answer, awaiting, **"Simulate reply"**, nudge, restart) and to a 5-step timeline
(`STEP_STATES[cycle.stage]`), an agent log (`cycle.log` — i18n keys + tone), and a mock
"records" list with its own status vocabulary (`requested | confirmed | completed | awaiting`).

### 1.7 Conversation UI and message handling

`ChatMessage { id, author: 'companion'|'user', text, language?, safety? }` — purely local.
No persistence, no network, replies are local dictionary strings and are labeled as
simulated (`common.simulated`, `cp.disclaimer`, `SimulatedPill`).

### 1.8 Existing frontend API/service files

**None.** Verified by repository-wide search: no `fetch(`, no axios, no `api`/`service`
modules, no `VITE_*` env reads.

---

## 2. Backend architecture summary

### 2.1 Stack and mounting

FastAPI (Python 3.12) + SQLAlchemy + Pydantic v2 + Alembic + SQLite. Routers
(`backend/app/main.py`): `health`, `auth`, `profiles`, `appointments`, `routines`,
`conversations`. Feature endpoints all live under `/api/v1`. CORS allows
`http://localhost:5173` and `http://localhost:5174` (the Vite dev servers).

### 2.2 Authentication and authorization

- JWT Bearer (HS256, `SECRET_KEY` env, default expiry **720 min**), header
  `Authorization: Bearer <token>`. Passwords bcrypt-hashed (cost 12).
- `get_current_user` → 401 `{"detail":"Not authenticated"}` (no/invalid/expired token,
  `WWW-Authenticate: Bearer`).
- Profile access (`deps.py`): **owner (elderly user) or linked caregiver**; otherwise 403;
  missing profile 404.
- Role gates: `require_elderly` (403 for caregivers) — used by `POST /profiles/elderly`.
- Owner-only actions: **granting caregiver access** (`POST .../caregivers` checks
  `profile.user_id == user.id` → 403) and **timezone changes**
  (`PUT /profiles/elderly/{id}` rejects `timezone` from non-owners → 403).
- Conversations are **per-user**: sessions belong to the creator; another user gets 404
  (no existence leak).

### 2.3 Data model (13 tables + `alembic_version`)

`users`, `elderly_profiles`, `caregiver_links`, `doctor_contacts`, `recurring_schedules`,
`appointment_cycles`, `appointment_events`, `daily_tasks`, `task_completions`,
`conversation_sessions`, `conversation_messages`, `daily_report_snapshots`,
`daily_report_amendments`.

Key relationships: `users1—1 elderly_profiles` (profile.user_id); `caregiver_links`
N—1 profile + N—1 user (many caregivers per profile); `recurring_schedule` N—1 profile;
`appointment_cycle` N—1 schedule; `daily_task` N—1 profile; `task_completions` N—1 task
(unique per date); `conversation_sessions` N—1 user, optional N—1 profile;
`daily_report_snapshots` unique per (profile, date).

### 2.4 Appointment state transitions (server side)

Identical 8 stages and identical `VALID_TRANSITIONS` table as the frontend
(`services/appointments.py:58`). Every transition is enforced server-side; an invalid one
→ **409** `{"detail":"Invalid transition: X -> Y"}`.

| Action endpoint | Effect |
| --- | --- |
| `POST /day3-due` | `day1Reminder → day3Question` |
| `POST /answer {answer: yes}` | `→ requestSent`, `consent=yes`, **`request_status=ready_to_send`** (never `sent`), event `consent_yes` |
| `POST /answer {answer: no}` | `→ requestDeclined`, `consent=no`, `request_status=none` |
| `POST /answer {answer: no_response}` | `→ elderlyNoResponse`, `consent=no_response` |
| `POST /reask` | only from `elderlyNoResponse`/`requestDeclined` → `day3Question` (else 409) |
| `POST /await-reply` | `→ awaitingDoctorReply` |
| `POST /doctor-reply {reply_text}` | only from `requestSent`/`awaitingDoctorReply` → `confirmed` — **the only path to confirmation** |
| `POST /book-directly` | `→ bookedDirectly` |
| `POST /restart` | `→ day1Reminder`, resets consent/request_status/reply |
| `POST /nudge` | only from `elderlyNoResponse`/`awaitingDoctorReply`; in-app record only (else 409) |

`request_status`: `none → ready_to_send`; `sent` is **reserved** for a future email
provider and unreachable through any endpoint. Every cycle response carries truthful
computed fields: `display_status`, `display_label` (exactly
**"Appointment request ready to send"** for a consented request; "Email sent" only if
`request_status == sent`), `email_sent` (always `false` in this phase).

### 2.5 Daily task and report endpoints

- Checklist day defaults to the **elderly profile owner's local date** (`users.timezone`,
  default `Asia/Kolkata`; instants stored as UTC; stored dates never rewritten).
- Completions are idempotent per (task, date); `verification_status` is written as
  `self_reported` (a `verified` status exists for a future verification flow).
- Reports: provisional (generated from current records) vs **finalized immutable
  snapshots** (`daily_report_snapshots`). `POST /reports/finalize` → 201; repeat → 409;
  future local date → 422. Corrections go to append-only
  `POST /reports/{day}/amendments {reason}` (409 if not finalized).
- `GET /reports` defaults to the last 30 days ending the owner's local today.

### 2.6 Conversation endpoints (storage only)

Session create/list/get, message append/list. The backend **never generates a reply**,
never transcribes and never produces simulated assistant output. Note: `ended_at` exists
in the schema but **no endpoint ever sets it** (verified by repository-wide search).

### 2.7 Error contract

| Status | Body |
| --- | --- |
| 400 | `{"detail":"Unknown answer"}` |
| 401 | `{"detail":"Not authenticated"}` / `{"detail":"Invalid or expired token"}` + `WWW-Authenticate: Bearer` |
| 403 | `{"detail":"<reason>"}` (authorization, role, owner-only) |
| 404 | `{"detail":"<resource> not found"}` |
| 409 | `{"detail":"<reason>"}` — invalid transition, duplicate link, repeat finalize, non-finalized amendment, IntegrityError → `{"detail":"Conflicting request"}` |
| 422 | FastAPI validation: `{"detail":[{"loc","msg","type"}, …]}` (**array**, not string) |
| 500 | `{"detail":"Internal server error"}` (global handler) |

Validation rules worth noting: `password ≥ 8`, `role ∈ {elderly, caregiver}`,
`day_of_month 1–28`, `time` pattern `HH:MM[ AM/PM]`, `answer ∈ {yes,no,no_response}`,
`conversation_type ∈ {companion,help}`, `sender ∈ {user,companion}`, `title 1–160`,
`minutes 0–1440`, `reason 1–2000` (amendment), IANA `timezone` validated via `zoneinfo`.

---

## 3. Complete frontend-to-backend API mapping

Legend for **Auth**: `—` = no token required; `B` = Bearer token; `B(elderly)` = Bearer +
role gate; `B(access)` = Bearer + owner-or-linked-caregiver; `B(owner)` = Bearer + profile
owner only.

### 3.0 Auth and session bootstrap — *no frontend equivalent exists (new screens required)*

| Frontend component | Current data source | Endpoint | Method | Request payload | Expected response | Auth | Gap |
| --- | --- | --- | --- | --- | --- | --- | --- |
| *(missing)* Login page | — | `/api/v1/auth/login` | POST | `{email, password}` | 200 `{access_token, token_type:"bearer", user:{id,email,name,role,language,phone,timezone}}` | — | **G1**: no auth UI at all; 401 on bad credentials |
| *(missing)* Register page | — | `/api/v1/auth/register` | POST | `{email, password≥8, name, role:"elderly"\|"caregiver", language?:"en\|hi\|bn", phone?}` | 201 `UserPublic` | — | **G1**; 409 if email exists |
| *(missing)* Bootstrap | — | `/api/v1/auth/me` | GET | — | 200 `UserPublic` | B | restore session on reload |
| *(missing)* Discover profile | — | **no endpoint** | — | — | — | — | **G3 (blocking)** — see §4 |

### 3.1 Feature 1 — Smart Recurring Doctor Appointment Agent

#### Setup data (page: `AppointmentSetupPage`, displayed on `AppointmentsPage` setup card)

| Frontend field (current source) | Endpoint | Method | Request payload | Response | Auth | Gap |
| --- | --- | --- | --- | --- | --- | --- |
| Elderly profile fields ← `mockProfile` | `GET /api/v1/profiles/elderly/{id}` | GET | — | `ElderlyProfileOut {id,name,email,language,timezone,age,phone,address,notes,caregivers[],doctors[],created_at}` | B(access) | profile id unknown to frontend (**G3**) |
| Elderly profile fields → `saveSetup` | `PUT /api/v1/profiles/elderly/{id}` | PUT | partial `{name?,age?,phone?,address?,notes?,language?,timezone?}` | 200 `ElderlyProfileOut` | B(access), **timezone → B(owner)** | 422 invalid tz; caregiver must not send `timezone` (**R7**) |
| Caregiver contact ← `mockCaregiver` | (inside profile response) `caregivers[]` | — | — | `[{id,name,email,phone,relationship}]` | B(access) | free-text edit has no matching write (**G8**) |
| Caregiver contact → `saveSetup` | `POST /api/v1/profiles/elderly/{id}/caregivers` | POST | `{caregiver_email, relationship?}` | 201 `{detail}` | **B(owner)** | only *links an existing account by email*; no name/phone edit; 404 no account, 409 already linked |
| Doctor contact ← `mockDoctor` | (inside profile response) `doctors[]` | — | — | `[{id,name,specialty,clinic,email,phone}]` | B(access) | — |
| Doctor contact → `saveSetup` | `POST /api/v1/profiles/elderly/{id}/doctors` | POST | `{name, specialty?, clinic?, email?, phone?}` | 201 `DoctorContactOut` | B(access) | **append-only**: repeated saves create duplicates; no PUT/DELETE (**G8**) |
| Schedule ← `mockSchedule` | `GET /api/v1/appointments/schedules?elderly_profile_id=` | GET | — | `ScheduleOut[] {id,frequency,day_of_month,time,reason,created_at}` | B(access) | frontend holds *one* schedule; backend returns a list (pick first) |
| Schedule → `saveSetup` | `POST /schedules?elderly_profile_id=` (first time) / `PUT /schedules/{id}` | POST/PUT | `{frequency:"monthly\|weekly", day_of_month:1–28, time:"HH:MM", reason?}` (PUT: same, partial) | 201/200 `ScheduleOut` | B(access) | multiple schedules allowed — UI must guard against duplicates |

#### Cycle state machine (page: `AppointmentsPage`)

| Frontend action (current) | Endpoint | Method | Request payload | Response | Auth | Gap |
| --- | --- | --- | --- | --- | --- | --- |
| Load cycle (`mockCycle`) | `GET /api/v1/appointments/cycles?elderly_profile_id=` | GET | — | `CycleOut[]` newest-first | B(access) | shape mismatch **G4** |
| — | `GET /api/v1/appointments/cycles/{id}` | GET | — | `CycleOut` | B(access) | 404 |
| "Record booking" from Day 1/3 etc. (`setCycleStage('bookedDirectly')`) | `POST /cycles/{id}/book-directly` | POST | — | `ActionResponse {cycle, notification}` | B(access) | 409 if invalid |
| "No booking yet" (`→ day3Question`) | `POST /cycles/{id}/day3-due` | POST | — | `ActionResponse` | B(access) | only from `day1Reminder` |
| "Ask again" (`→ day3Question` from no-response/declined) | `POST /cycles/{id}/reask` | POST | — | `ActionResponse` | B(access) | 409 otherwise |
| **Yes** (`→ requestSent`) | `POST /cycles/{id}/answer` | POST | `{answer:"yes"}` | `ActionResponse` (cycle.request_status=`ready_to_send`) | B(access) | must render `display_label` — **never** "Email sent" (**G11**) |
| **No** (`→ requestDeclined`) | `POST /cycles/{id}/answer` | POST | `{answer:"no"}` | `ActionResponse` | B(access) | — |
| **No answer** (`→ elderlyNoResponse`) | `POST /cycles/{id}/answer` | POST | `{answer:"no_response"}` | `ActionResponse` | B(access) | — |
| "Awaiting reply" (`→ awaitingDoctorReply`) | `POST /cycles/{id}/await-reply` | POST | — | `ActionResponse` | B(access) | — |
| "Simulate reply" (`→ confirmed`) | `POST /cycles/{id}/doctor-reply` | POST | `{reply_text}` (≥1 char) | `ActionResponse` (cycle.doctor_reply_text) | B(access) | label the button truthfully: *record the doctor's reply*; only from `requestSent`/`awaitingDoctorReply` |
| "Start next cycle" (`→ day1Reminder`) | `POST /cycles/{id}/restart` | POST | — | `ActionResponse` | B(access) | resets reply/consent server-side |
| "Nudge caregiver" | `POST /cycles/{id}/nudge` | POST | — | `{detail}` Message | B(access) | 409 outside no-response/awaiting |
| Set dates (`PUT .../dates` — not used yet) | `PUT /cycles/{id}/dates` | PUT | `{target_date?, day1_due_date?, day3_due_date?}` | `CycleOut` | B(access) | needed to replace `DEMO_*` dates |
| New cycle | `POST /cycles?elderly_profile_id=` | POST | `{schedule_id?, target_date?, day1_due_date?, day3_due_date?}` | 201 `CycleOut` | B(access) | — |
| Timeline steps (`STEP_STATES[stage]`) | derived from `cycle.stage` | — | — | — | — | stage names identical ✓ |
| Agent log (`cycle.log` i18n keys) | `cycle.events[]` | — | — | `[{id, event_type, detail, created_at}]` | — | **G4c**: plain-English `detail`, no tone, no i18n keys |
| Email draft modal (`cycle.draft`) | **no endpoint** | — | — | — | — | **G4b**: backend stores no draft |
| Mock records card (`mockAppointmentRecords`) | derive from `GET /cycles` (+ `GET /schedules`) | GET | — | `CycleOut[]` | B(access) | **G5**: status vocabulary mismatch; `completed` state has no backend source |
| Cycle header label (`cycle.cycleLabel`, `keyDates`) | derive from `target_date` | — | — | — | — | localized strings are client-side only |

`CycleOut` wire shape (exact): `{id, elderly_profile_id, schedule_id, stage, consent,
request_status, target_date, day1_due_date, day3_due_date, doctor_reply_text,
doctor_responded_at, elderly_answered_at, created_at, updated_at,
events:[{id,event_type,detail,created_at}],
display_status, display_label, email_sent}`.

### 3.2 Feature 2 — Daily routine checklist

| Frontend action (current) | Endpoint | Method | Request payload | Response | Auth | Gap |
| --- | --- | --- | --- | --- | --- | --- |
| Render checklist (`tasks` + `completions` from AppState) | `GET /api/v1/routines/tasks?elderly_profile_id=&day=` | GET | `day` optional (ISO date) | `ChecklistOut {date, tasks:[TaskOut], completed_count, active_count}` | B(access) | **G6**: ids are ints, not `task-1` strings; no `titleByLang` |
| `toggleCompletion` → mark done | `POST /routines/tasks/{id}/completions?day=` | POST | — | 201 (200 if already done) `CompletionActionOut {task_id,date,completed,completion:{id,task_id,completed_date,reported_at,verification_status},created,undone}` | B(access) | `day` defaults to elder's local day — never the device day |
| `toggleCompletion` → undo | `DELETE /routines/tasks/{id}/completions?day=` | DELETE | — | 200 `CompletionActionOut (undone)` | B(access) | idempotent |
| Reported-time badge (`completions[id]` ISO) | from `completion.reported_at` | — | — | UTC timestamp | — | format in elder's timezone |
| **Verification badge** (not present yet) | from `completion.verification_status` | — | — | `self_reported \| verified` | — | **requirement**: preserve self-reported vs independently verified distinction — today's UI shows only reported/not-reported |
| `resetDay` button | **no equivalent** (intentional: real records) | — | — | — | — | remove button or re-scope; undo is per-task |
| `addTask` | `POST /routines/tasks?elderly_profile_id=` | POST | `{title(1–160), time_label?, notes?, minutes?, active?}` | 201 `TaskOut` | B(access) | — |
| `updateTask` | `PATCH /routines/tasks/{id}` | PATCH | partial `{title?, time_label?, notes?, minutes?, active?}` | 200 `TaskOut` | B(access) | `minutes` auto-derived from `time_label` when omitted |
| `removeTask` | `DELETE /routines/tasks/{id}` | DELETE | — | `{detail:"Task deleted"}` | B(access) | completions cascade server-side |

`TaskOut` wire shape: `{id, elderly_profile_id, title, time_label, notes, minutes, active,
completed, completion: {id, task_id, completed_date, reported_at, verification_status} | null}`.

### 3.3 Feature 2 — Family reports

| Frontend action (current) | Endpoint | Method | Request payload | Response | Auth | Gap |
| --- | --- | --- | --- | --- | --- | --- |
| Report page summary + rows (computed from tasks/completions, date = `DEMO_TODAY`) | `GET /routines/reports/{day}?elderly_profile_id=` | GET | `day` = ISO date | `ReportOut {date, timezone, generated_at, summary:{total, completed, missing, self_reported, verified}, rows:[{task_id,title,time_label,notes,status,reported_at,reported_by,reported_by_user_id}], finalized, finalized_at, finalized_by, schema_version, content_hash, amendments:[{id,report_date,reason,recorded_by,created_at}]}` | B(access) | **G7**: use API `date`/`timezone`, not `DEMO_TODAY`; summary keys differ (`reported` vs `completed`) |
| Historical reports *(requirement — no UI yet)* | `GET /routines/reports?elderly_profile_id=&start=&end=` | GET | optional ISO range (default: last 30 days) | `ReportSummaryOut[] {date, completed, total, finalized}` | B(access) | needs a date-list affordance on the report page |
| *(optional)* Freeze a day | `POST /routines/reports/finalize?elderly_profile_id=&day=` | POST | — | 201 `ReportOut` (frozen) | B(access) | 409 repeat finalize; 422 future date; no scheduler — explicit action only |
| *(optional)* Correct a finalized report | `POST /routines/reports/{day}/amendments?elderly_profile_id=` | POST | `{reason}` | 201 `ReportAmendmentOut` | B(access) | 409 if not finalized |
| "Share report" button (currently just a toast) | **no endpoint — by design (no email)** | — | — | — | — | keep local or remove; must not imply a real send |

### 3.4 Feature 3 — Multilingual voice companion (storage only)

| Frontend action (current) | Endpoint | Method | Request payload | Response | Auth | Gap |
| --- | --- | --- | --- | --- | --- | --- |
| Open Talk mode | `POST /api/v1/conversations/sessions` | POST | `{conversation_type:"companion", language:"en\|hi\|bn", elderly_profile_id?}` | 201 `SessionOut {id,conversation_type,language,elderly_profile_id,started_at,ended_at,message_count}` | B | pass current profile id when known; 403 if not accessible |
| Open Help mode | same | POST | `{conversation_type:"help", …}` | same | B | — |
| Send message (user) | `POST /sessions/{id}/messages` | POST | `{sender:"user", content(1–8000)}` | 201 `MessageOut {id,session_id,sender,content,created_at}` | B (owner of session) | 404 if not your session |
| Companion reply (local canned text) | `POST /sessions/{id}/messages` | POST | `{sender:"companion", content}` | 201 `MessageOut` | B | store it, but **do not present it as AI** (requirement): keep the existing "Simulated"/disclaimer labels |
| Reload history (currently lost on refresh) | `GET /sessions/{id}/messages` or `GET /sessions/{id}` (detail incl. messages) | GET | — | `MessageOut[]` / `SessionDetailOut` | B | restore on mount |
| Resume previous session | `GET /sessions` | GET | — | `SessionOut[]` newest-first | B | pick latest matching `conversation_type` |
| "End conversation" (`ended` state) | **no endpoint** | — | — | — | — | **G9**: `ended_at` is never written by any code; keep state local or add endpoint |
| Mic / Repeat buttons | **no STT/TTS — out of scope** | — | — | — | — | keep simulated labeling; do not imply real speech |

### 3.5 Dashboard (`DashboardPage`)

| Element (current source) | Endpoint(s) | Method | Response | Auth | Gap |
| --- | --- | --- | --- | --- | --- |
| Greeting + date (`mockProfile`, `DEMO_TODAY`) | `GET /profiles/elderly/{id}` + date from `GET /tasks` (`date`) | GET | `ElderlyProfileOut` / `ChecklistOut.date` | B(access) | replace fixed date with elder's local date |
| Appointment badge (`ap.status.requested`, hardcoded) | `GET /appointments/cycles?elderly_profile_id=` (latest) | GET | `CycleOut.display_status/display_label` | B(access) | **must become truthful**: "Appointment request ready to send" when consented |
| Routine progress (`tasks`+`completions`) | `GET /routines/tasks?elderly_profile_id=` | GET | `completed_count` / `active_count` | B(access) | — |
| Attention list (3 static strings) | derive from latest cycle stage + `ChecklistOut` + target date | — | — | B(access) | static dental-visit line must become data-driven |
| Contacts cards (mock caregiver/doctor) | `GET /profiles/elderly/{id}` → `caregivers[]`, `doctors[]` | GET | see §3.1 | B(access) | — |

### 3.6 Cross-cutting

| Frontend concern | Backend | Notes |
| --- | --- | --- |
| Language selection (`localStorage`) | `users.language` (register + profile PUT) | decide: keep localStorage as UI-only preference, optionally sync to profile |
| 404 page | 401/403/404/409/422/500 from API | error rendering layer needed (**§5.4**) |
| Health banner *(not present)* | `GET /health` → `{status,app,version,environment,database}` (503 if DB down) | optional startup check |

---

## 4. Integration gaps

| # | Gap | Severity | Detail |
| --- | --- | --- | --- |
| **G1** | **No authentication UI or state** | Blocking | No login/register screens, no token handling, no role awareness (elderly vs caregiver). Backend requires a Bearer token on every endpoint except `/health`, `/register`, `/login`. |
| **G2** | **No API client / service layer** | Blocking | Zero network code; no base-URL config, no error handling, no loading states. |
| **G3** | **No way to discover the elderly profile id after login** | Blocking (backend) | The backend exposes `GET /profiles/elderly/{id}` only — there is **no "list my profiles" endpoint**. An elderly user could remember the id from profile creation; a **linked caregiver cannot obtain it at all**. A new read endpoint is required (see §7). |
| **G4** | **Appointment cycle shape mismatch** | High | (a) `id` string→int, `elderlyAnswered`↔`elderly_answered_at`, `doctorReply`↔`doctor_reply_text`; (b) **email draft exists only client-side** — no backend field; (c) `log` entries are i18n keys + tone, `events` are plain-English `detail` + `event_type` (unlocalizable as-is); (d) localized `cycleLabel`/`keyDates` must be derived from `target_date`. |
| **G5** | **`mockAppointmentRecords` has no backend source** | High | Must be derived from `GET /cycles`. Frontend status vocabulary (`requested/confirmed/completed/awaiting`) ≠ backend `display_status` (`ready_to_send/confirmed/awaiting_doctor_reply/…`). A `completed` (visit happened) state is not tracked by the backend at all. |
| **G6** | **Task/completion shape mismatch** | High | `id: string`→`int`; `titleByLang` (per-language titles) has **no backend field**; `completions: Record<string,string>`→ `completion` object with `verification_status` (must be surfaced). |
| **G7** | **Report page is computed, not fetched** | High | Must switch to `GET /reports/{day}` (authoritative `summary`, `rows`, `finalized`, amendments) + `GET /reports` for history (requirement). Summary label mapping: reported→`completed`, missing→`missing`, total→`total`; add `self_reported`/`verified` display (requirement). |
| **G8** | **Setup form is one atomic save; backend is several independent writes** | High | Partial-failure handling needed. Caregiver block: only `relationship` is settable (at link time); name/phone/email belong to the linked account — **no update endpoint**. Doctor block: POST-only append — repeated saves create duplicates (**no PUT/DELETE**). |
| **G9** | **Conversation persistence missing + no end-session endpoint** | Medium | Messages live in component state (lost on refresh). `ended_at` exists but **no endpoint writes it** — either keep `ended` local or add `POST /sessions/{id}/end`. |
| **G10** | **Dates: fixed demo calendar vs real clock** | High | Frontend never reads the real clock; backend uses real dates in the elder's timezone. `DEMO_TODAY`/`DEMO_VISIT_*`/`DEMO_KEY_DATES` must be replaced by API dates (`ChecklistOut.date`, `ReportOut.date`, `target_date`, `day1_due_date`, `day3_due_date`) and formatted in the elder's `timezone`. |
| **G11** | **Status-name and truthfulness mismatch** | High (requirement) | `'ap.stageYesTitle'` = "Request email sent (simulated)" and dashboard `'ap.status.requested'` = "Request sent — not confirmed" must be replaced by `display_label` ("Appointment request ready to send") / `display_status` (`ready_to_send`). Client and server both enforce transitions; server 409 wins. |
| **G12** | **Casing conventions** | Medium | Frontend camelCase (`dayOfMonth`, `timeLabel`, `cycleLabel`) vs backend snake_case (`day_of_month`, `time_label`) — mappers required in the API layer. |
| **G13** | **Mock/simulated labeling inventory** | Medium | `mockData.ts` seeds, `common.mockOnly` pills, demo banner text, hardcoded attention lines, fake mic timer. Keep "simulated" only where still true (voice, canned replies, no email); remove where data becomes real. |
| **G14** | **Missing endpoints inventory** | see §7 | list profiles (**required**), end session, doctor update/delete, caregiver contact update, draft storage (optional). Report sharing intentionally absent (no email — do not fake it). |
| **G15** | **Token lifecycle** | Medium | 12 h expiry, no refresh token, no revocation. Needs 401 → re-login handling and persistence strategy. |
| **G16** | **Single-family assumption** | Medium | The UI assumes one anonymous family; real auth introduces roles, multiple caregivers, and owner-only actions (timezone, caregiver linking) that must be hidden/disabled per role. |

---

## 5. Proposed integration architecture

### 5.1 Centralized API client (new `src/api/`)

```
src/api/
  client.ts        # fetch wrapper: base URL, JSON, Bearer header, timeout, ApiError
  types.ts         # wire types exactly as the backend serializes them (snake_case)
  mappers.ts       # wire → domain (camelCase) converters
  auth.ts          # login, register, me
  profiles.ts      # profile CRUD, caregivers, doctors
  appointments.ts  # schedules + cycles + actions
  routines.ts      # tasks, completions, reports, finalize, amendments
  conversations.ts # sessions + messages
```

`client.ts` responsibilities:

- `request<T>(path, { method, body, query, auth })` → parsed JSON or `throw ApiError`.
- `ApiError { status, detail: string | ValidationError[] , isNetworkError }` — normalizes
  the two backend error shapes (string `detail` for 401/403/404/409; array `detail` for 4022/422-style validation).
- Attaches `Authorization: Bearer <token>` when a token exists.
- `AbortController` timeout (e.g. 10 s) + `isNetworkError` for offline/backend-down copy.
- On **401** → clear session and redirect to `/login` (single handler, not per-call).

### 5.2 Environment-based backend URL

- `src/config/env.ts`: `export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000'`.
- Ship `.env.development` with `VITE_API_BASE_URL=http://127.0.0.1:8000` (non-secret —
  safe to commit) and document `.env.local` for overrides.
- Alternative considered: Vite dev proxy (`/api → 127.0.0.1:8000`) to avoid CORS — both
  work (backend already allows `localhost:5173/5174`); recommend the env variable first
  because it needs no `vite.config.ts` change and works for any host later.
- **No API keys exist or are needed** — the only credential is the per-user JWT returned
  at login; never bake secrets into the bundle.

### 5.3 JWT handling and authentication state (new `src/auth/`)

- `AuthContext` holding `{ status: 'loading'|'anonymous'|'authenticated', user, token }`.
- `login()`, `register()`, `logout()`; token persisted in `localStorage` (`care-token`) so
  a reload keeps the session; bootstrap with `GET /me` on mount (401 → anonymous).
  *(Tradeoff: localStorage is XSS-readable; HttpOnly cookies are not possible because the
  backend returns the token in the response body — document this, keep the surface small.)*
- Route guard component wrapping the app shell: no token → redirect `/login`;
  `role` and `elderly_profile_id` kept in context for owner-only UI decisions.
- New screens: `/login`, `/register` (elderly vs caregiver choice), plus a profile
  bootstrap step: elderly → create profile if `GET`-less (id stored from creation
  response); caregiver → requires the new list endpoint (§7, G3).

### 5.4 API error handling, loading and error states

- Every data-loading page: `idle | loading | error | ready` → spinner/`Banner` while
  loading, error `Banner` with Retry (reuse existing `Banner`/`Button` components; add
  translation keys).
- Mutation failures: toast via existing `ToastProvider` for 409/403/network; inline field
  errors for 422 (map `detail[].loc` → form field, `msg` → message) in
  `AppointmentSetupPage` and `TaskManagerPage`.
- 403 → permission copy (e.g. caregiver attempting owner-only actions — UI should already
  hide these); 409 on transitions → refetch cycle and re-render (server is the source of
  truth; keep `isValidTransition` as a fast local path only).

### 5.5 Data fetching and refresh strategy

- **No new dependencies**: plain `fetch` + small hooks
  (`useApi(getter, deps)` returning `{data, error, loading, refetch}`); React Query/TanStack
  explicitly *not* added (keeps `package.json` untouched for this phase; can be revisited).
- Pattern: load on mount; **refetch after every successful mutation** (datasets are tiny —
  one profile, ≤ tens of tasks, one active cycle) — simple and always consistent.
- Mutations are not optimistic (correctness > snappiness for a care app).
- Companion: append messages locally for immediacy, persist both sides with two
  `POST .../messages` calls, reconcile from `GET` on load.

---

## 6. Recommended integration order

| Stage | Scope | Why this order |
| --- | --- | --- |
| **0. Scaffolding + auth** | `src/api/*`, `src/config/env.ts`, `AuthContext`, login/register screens, route guard, error/loading primitives — **plus the required backend list-profiles endpoint** | Nothing else can be fetched without a token and a profile id |
| **1. Profile + setup** | Dashboard contacts, `AppointmentSetupPage` (profile PUT, schedule POST/PUT, doctor POST, caregiver link) | Profile is the root entity every feature reads |
| **2. Checklist + tasks** | `RoutinePage`, `TaskManagerPage` — GET/PATCH/DELETE/complete/undo | Smallest full CRUD loop; proves client + errors + timezone day handling |
| **3. Reports** | `RoutineReportPage` → `GET /reports/{day}` + history list (`GET /reports`), verification-status badges, optional finalize/amend UI | Builds directly on stage 2 data |
| **4. Appointments** | Schedules, cycles, all transition actions, `display_status/display_label` rendering, events log, records derived from cycles, draft modal kept client-side | Largest feature — benefits from the mature client/error patterns |
| **5. Companion storage** | Sessions + messages for talk & help modes, history restore; keep simulated replies labeled | Independent; lowest risk; storage-only per requirement |
| **6. Cleanup + hardening** | Remove/gut `mockData.ts` and `DEMO_*` constants, replace mock/simulated labels where data is now real, timezone-correct date formatting, full regression (backend pytest suite, `npm run typecheck`, `npm run lint`, `npm test`, manual E2E) | Ensures no mock data ships behind real data |

---

## 7. Risks and required backend changes

### 7.1 Backend changes required (must be approved before Stage 0)

| Change | Endpoint | Reason | Schema impact |
| --- | --- | --- | --- |
| **List profiles accessible to the caller** | `GET /api/v1/profiles` → `ElderlyProfileOut[]` (owner's own profile + linked profiles via `caregiver_links`) | **G3/Blocking**: after login neither an elderly user (on a new device) nor a caregiver can discover a profile id; every feature needs `elderly_profile_id` | None — read-only endpoint, no migration |

### 7.2 Backend changes optional (recommend deferring)

| Change | Reason | Schema impact |
| --- | --- | --- |
| `POST /api/v1/conversations/sessions/{id}/end` (sets `ended_at`) | G9 — mirror the UI's End action | None (column exists) |
| `PUT/DELETE /profiles/elderly/{id}/doctors/{doctor_id}` | G8 — avoid duplicate doctor rows from repeated setup saves | None |
| `PUT /profiles/elderly/{id}/caregivers/{link_id}` (relationship edit) or caregiver self-update of phone/name | G8 — setup page currently edits caregiver contact fields with no endpoint | None |
| Optional email-draft storage on the cycle | G4b — today the draft is client-generated from schedule/doctor data (acceptable) | Would need a column + migration |

**Explicitly out of scope:** AI/LLM replies, STT/TTS, real email sending, background
scheduling/finalization, notifications — none exist and none are to be added.

### 7.3 Risks

| # | Risk | Impact | Mitigation |
| --- | --- | --- | --- |
| R1 | No profile discovery (until §7.1 lands) | Caregiver login is a dead end | Ship `GET /profiles` first in Stage 0 |
| R2 | Status vocabulary drift (`requested` vs `ready_to_send`) | Could reintroduce the false "Email sent" impression | Render `display_label`/`display_status` exclusively; delete `ap.stageYesTitle`-based rendering; acceptance test on all stages |
| R3 | Event log localization (English backend `detail` vs i18n keys) | Mixed-language UI | Map `event_type` → localizable title client-side; show backend `detail` as fallback |
| R4 | Demo dates vs real dates/timezones | Wrong "today" for elders near midnight (IST vs UTC) | Never compute dates client-side; always use API-provided `date`/`timezone`; format with `Intl` + elder zone |
| R5 | 12 h token expiry, no refresh | Sudden 401 mid-use | Global 401 handler → login screen with return path; show session-expired toast |
| R6 | Two error body shapes (string vs array `detail`) | Broken error rendering | Normalized `ApiError` (§5.1) |
| R7 | Owner-only rules (timezone, caregiver granting) and elderly-only profile creation | 403s if UI doesn't match authorization model | Role-aware UI from `user.role`; hide owner-only controls for caregivers |
| R8 | Mock removal churn (`titleByLang`, records, draft, attention list) | Regressions in three languages | Stage 6 checklist; keep `npm test` transition-table test green |
| R9 | No end-session endpoint | `ended_at` stays null forever | Local `ended` state now; optional endpoint later |
| R10 | Append-only doctor contacts | Duplicate rows after repeated setup saves | Client dedupe (skip POST if unchanged) until optional PUT exists |
| R11 | localStorage token (XSS-readability) | Token theft if XSS appears | Keep dependency surface minimal (no `dangerouslySetInnerHTML`), short expiry note in docs |
| R12 | SQLite single instance, no pagination | Fine at demo scale | Note only — no action |

---

## 8. Files likely to be modified during integration

### 8.1 New files (frontend)

| File | Purpose |
| --- | --- |
| `src/config/env.ts` | `VITE_API_BASE_URL` resolution |
| `.env.development` | non-secret base URL (commit) |
| `src/api/client.ts`, `types.ts`, `mappers.ts` | fetch wrapper, wire types, camelCase mappers |
| `src/api/{auth,profiles,appointments,routines,conversations}.ts` | domain calls |
| `src/auth/AuthContext.tsx`, `src/auth/RouteGuard.tsx` | session state + guards |
| `src/features/auth/LoginPage.tsx`, `RegisterPage.tsx` (+ optional `ProfileBootstrap`) | new screens (required by G1) |
| `src/hooks/useApi.ts` (or equivalent) | loading/error/refetch helper |

### 8.2 Modified files (frontend)

| File | Change |
| --- | --- |
| `src/App.tsx` | add auth provider, `/login`, `/register` routes, guard |
| `src/components/layout/AppShell.tsx` | user menu / logout, role-aware nav |
| `src/state/AppState.tsx` | strip mock seeds; keep only true UI state (or retire in favor of hooks) |
| `src/data/mockData.ts`, `src/config/app.ts` | remove/retire mock entities and `DEMO_*` constants |
| `src/features/dashboard/DashboardPage.tsx` | API-driven greeting, badge, progress, contacts, attention |
| `src/features/appointments/AppointmentsPage.tsx` | cycle from API, action buttons → endpoints, `display_label`, events log, derived records, truthful labels |
| `src/features/appointments/AppointmentSetupPage.tsx` | multi-call save, 422 field errors, invite-by-email caregiver, doctor dedupe |
| `src/features/routine/RoutinePage.tsx`, `TaskManagerPage.tsx`, `RoutineReportPage.tsx` | API checklist/CRUD/report/history, verification badges, real dates |
| `src/features/companion/CompanionPage.tsx`, `HelpModePage.tsx` | session + message persistence, history restore |
| `src/i18n/translations.ts` | replace `ap.stageYesTitle`/`ap.status.requested` rendering with API labels; add loading/error/auth keys |
| `src/data/types.ts` | align domain types with API mappers |
| `src/data/cycleTransitions.ts` (+ test) | keep as client fast-path (unchanged semantics) |
| `vite.config.ts` | only if the proxy option is chosen |
| `package.json` | **expected unchanged** (no new runtime deps) |

### 8.3 Backend files (only if §7 changes are approved)

| File | Change |
| --- | --- |
| `backend/app/routes/profiles.py` (+ `schemas/profiles.py`, tests, README) | add `GET /api/v1/profiles` — **no migration required** |
| optionally `routes/conversations.py`, `routes/profiles.py` | end-session, doctor PUT/DELETE (also no migrations) |

---

## 9. Stage-by-stage implementation plan

> Each stage ends with: backend `pytest` still green (96 tests), `npm run typecheck`,
> `npm run lint`, `npm test`, and a manual E2E pass against
> `uvicorn app.main:app --host 127.0.0.1:8000` + `npm run dev`.

### Stage 0 — API scaffolding, auth and profile discovery
- **Backend (if approved):** `GET /api/v1/profiles` (owner + linked), tests, README.
- **Frontend:** `src/api/*` client + types + mappers; `env.ts`; `AuthContext` with
  login/register/logout/`/me` bootstrap; login & register screens; route guard; loading/
  error Banner pattern; global 401 handling.
- **Acceptance:** register (both roles) → login → reload keeps session → logout; 401 on
  bad credentials renders inline; token attached to a probe `GET /me`; elderly sees own
  profile after bootstrap, caregiver sees linked profile(s).

### Stage 1 — Profile and appointment setup data
- `GET/PUT /profiles/elderly/{id}`; schedule list/create/update; doctor create (with
  dedupe); caregiver link-by-email (owner-only UI).
- Dashboard contacts + greeting from API; `AppointmentSetupPage` split into per-block
  saves with 422 field mapping and partial-failure toasts; hide `timezone` editing for
  caregivers (403-safe).
- **Acceptance:** setup survives reload; caregiver cannot change timezone; invalid IANA
  zone shows a field error; linking a non-existent caregiver email → 404 message.

### Stage 2 — Checklist and task management
- `GET /tasks` (elder's local day), complete/undo (POST/DELETE completions), task
  POST/PATCH/DELETE; `RoutinePage` + `TaskManagerPage` on API; sort by `minutes`; render
  `verification_status`.
- **Acceptance:** done/undo persists across reload; default `date` matches the elder's
  timezone day (not the device day); deleting a task removes it everywhere; `titleByLang`
  dropped without layout regressions (en/hi/bn show the single stored title).

### Stage 3 — Reports
- `GET /reports/{day}` for the report page (real summary/rows/finalized/amendments);
  history list via `GET /reports` (new date picker/list on the report page — required for
  historical finalized reports); show `self_reported` vs `verified` distinctly; optional
  finalize + amend actions for authorized users; keep "share" local-only or remove.
- **Acceptance:** finalized day stays byte-stable after task edits (hash visible);
  repeat finalize → 409 toast; future date → 422; provisional vs finalized labeled.

### Stage 4 — Appointment agent
- Schedules + cycles load; wire every stage button to its action endpoint (mapping in
  §3.1); render `display_label`/`display_status`/`email_sent` — **"Appointment request
  ready to send"** on consent, never "Email sent"; replace `ap.stageYesTitle` rendering;
  events log from `events[]` (event_type → i18n title, tone derived); derive records list
  from cycles; keep the draft modal client-generated (label unchanged: nothing sent);
  set cycle dates from real schedule data (replace `DEMO_VISIT_*`).
- **Acceptance:** full walk-through of all 8 stages against the API (409 on invalid
  attempts); consent screen shows the exact required label with `email_sent: false`;
  doctor reply is the only path to `confirmed`; restart resets state server-side.

### Stage 5 — Companion storage
- Create session per mode; persist user + companion messages; restore history from
  `GET /sessions`/`GET /sessions/{id}`; `language` follows UI; `elderly_profile_id`
  attached when known; keep canned replies and mic **clearly labeled as simulated** (no
  AI claims); End stays local (or optional endpoint).
- **Acceptance:** refresh restores the conversation; another account cannot read it
  (404); no UI copy implies real AI/STT/TTS; help-mode safety banner intact.

### Stage 6 — Mock removal, labels and hardening
- Remove `mockData.ts` usage and `DEMO_*` constants; audit every `common.mockOnly` /
  `common.simulated` pill (keep only where still true: voice, canned replies, no email);
  timezone-aware date formatting throughout; attention list data-driven; final regression
  (backend suite, typecheck, lint, frontend test, live smoke across all three features);
  update `README` notes if needed.
- **Acceptance:** zero references to mock entities in rendered UI; all three features
  fully driven by the API; backend contract unchanged except approved additions; no AI,
  no email, no STT/TTS, no scheduler introduced; Phase 3 remaining stages not started.

---

**End of audit. No implementation has been performed. Awaiting review of this plan
before any integration work begins.**
