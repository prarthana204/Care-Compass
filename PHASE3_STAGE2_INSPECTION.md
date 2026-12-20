# Phase 3 — Stage 2 Inspection: Daily Routine & Task Integration (Read-Only)

**Date:** 20 December 2026
**Branch:** `main` (Stage 0 `a02513c` + env fix `2d8f6b5`, Stage 1 reviewed and pushed)
**Status:** ✅ Read-only inspection complete. **No project files were modified, created, deleted or formatted — except this deliverable.** No implementation started.

---

## 1. Frontend findings

### 1.1 The daily-routine screens

| Route | File | Role |
|---|---|---|
| `/routine` | `src/features/routine/RoutinePage.tsx` | Daily checklist ("My day"): greeting, progress bar, task list, mark-done/undo button, self-report note, "Start the day again" button |
| `/routine/tasks` | `src/features/routine/TaskManagerPage.tsx` | Task setup (CRUD): list, add/edit modal, delete-confirm modal |
| `/routine/report` | `src/features/routine/RoutineReportPage.tsx` | Family report tab (out of scope this stage — see Q2) |
| (shared) | `src/features/routine/RoutineTabs.tsx` | Sub-navigation only — no changes expected |

### 1.2 How tasks are loaded and stored

- All task state lives in the in-memory `AppStateProvider` (`src/state/AppState.tsx`):
  - `useState<DailyTask[]>(mockTasks)` — seeded from `src/data/mockData.ts` (`mockTasks`: 7 demo tasks with `titleByLang` translations).
  - `useState<Record<string, string>>(mockCompletions)` — seeded with 3 completions at fixed timestamps `2026-11-01T08:05:00 / 08:40:00 / 09:35:00` (`DEMO_TODAY_ISO`).
- **Nothing is persisted.** A refresh resets tasks and completions to the seed (the user's own taps are lost — the exact gap Stage 2 must close).
- Mutations: `addTask` (id `task-${Date.now()}`), `updateTask`, `removeTask` (also clears that task's completion), `toggleCompletion`, `resetDay` (clears all completions).

### 1.3 Completion and undo

- `toggleCompletion(taskId)`: flips `completions[taskId]` — stores `new Date().toISOString()` on complete, deletes the key on undo (`AppState.tsx:181-188`).
- The checklist derives "reported" purely from the record's presence; `RoutinePage` shows a "Reported at {time} (by you)" badge (`rt.reportedAt`) or "Not reported yet" (`rt.notReported`).
- There is no per-completion identity, reporter identity, or verification status in the frontend shape.

### 1.4 Completion timestamps

- Recorded (when the mock is used): ISO strings from `clock()` = `new Date().toISOString()` (UTC with `Z`), or the fixed mock values above.
- Displayed via `formatReportedAt()` → `Intl.DateTimeFormat` on `new Date(iso)` (browser-local rendering of the instant).

### 1.5 Current date and timezone handling

- **None.** Routine screens show no date at all. The only date used in the feature is the fixed `DEMO_TODAY` ("Sunday, 1 November 2026") on the report tab, plus `DEMO_TODAY_ISO` for mock timestamps (`src/config/app.ts`). No clock, no IANA timezone logic exists anywhere in the routine feature.

### 1.6 Caregiver view / management

- Both roles see the identical three tabs — there is **no role gating in the UI**. `TaskManagerPage` copy is caregiver-oriented ("Set up the daily tasks"), and the backend equally allows both roles (§4), so no role split is required.

### 1.7 Mock data, fixed dates, in-memory state related to daily tasks

| Item | Location | Notes |
|---|---|---|
| `mockTasks` (7 tasks, `titleByLang`) | `src/data/mockData.ts:96-188` | Retire candidate (Q4) |
| `mockCompletions` (3 fixed) | `src/data/mockData.ts:191-195` | Retire candidate (Q4) |
| Task/completion state + `addTask/updateTask/removeTask/toggleCompletion/resetDay` | `src/state/AppState.tsx:27-33, 44-45, 163-190` | Retire candidate (Q4) |
| `DailyTask` (string id, `titleByLang`) | `src/data/types.ts:70-81` | Needs wire/domain split |
| `DEMO_TODAY`, `DEMO_TODAY_ISO` | `src/config/app.ts:32-39` | `DEMO_TODAY_ISO` used only by `mockCompletions` |
| `SimulatedPill "Mock data"` | `RoutinePage.tsx:40`, `RoutineReportPage.tsx:46` | False once live |
| `common.demoBanner` + `common.mockOnly` span | `TaskManagerPage.tsx:104,110` | False once live |
| "(demo only)" toasts | `rt.addedToast/updatedToast/removedToast` (en/hi/bn) | False once live |
| `rt.resetDay` button | `RoutinePage.tsx:163-168` | No backend equivalent (Q3) |
| Report-tab demo copy + `rt.reportShareToast` | `RoutineReportPage.tsx` | Stays (report remains demo, Q2) |

### 1.8 Existing infrastructure to reuse (no new dependencies)

- `src/api/client.ts` — `request<T>()` with `query` support, JWT, timeout, `ApiError`.
- `src/api/errors.ts` — `parseErrorBody` (422 → `fieldErrors` keyed by last `loc` segment), `describeApiError` (status → localized message).
- `src/state/SetupDataContext.tsx` — `selectedProfileId` / `profile` / explicit `idle|loading|error|ready` statuses, tagged results, `care-selected-profile` persistence (Stage 1 D4/D12 patterns).
- `src/components/ui/` — `Banner`, `LoadingRow`, `Modal`, `Field`, `Button`, `Card`, `Badge`; `useToast`; `localized()`; `AppShell.isLiveScreen`.
- Test setup: pure `node --test` unit tests (`tsconfig.test.json` has no DOM — tests must stay pure).

### 1.9 Consumers of the current mock task state (beyond the routine screens)

- `DashboardPage.tsx:46-50, 78-81, 94` — routine-card progress badge (`rt.progress`) and attention-list entry `dash.attention.tasks` from mock tasks/completions (Q1).
- `RoutineReportPage.tsx:30` — whole report from mock tasks/completions (Q2).
- `AppointmentsPage` uses `useAppState` only for the **cycle** (unrelated, stays).

---

## 2. Backend API inventory (verified by reading implementation + tests — not by name)

Router: `backend/app/routes/routines.py`, prefix **`/api/v1/routines`**, registered in `main.py:61`.
Common auth for **every** endpoint below: `Authorization: Bearer <JWT>` (`get_current_user`, else **401**) **and** profile access via `user_can_access_profile` — the profile owner (elderly user) or a linked caregiver (else **403**; missing profile/task → **404**). No `require_elderly`/`require_caregiver` role gate is applied (see §4).

### 2.1 Task creation — `POST /api/v1/routines/tasks?elderly_profile_id={id}`

- **Auth:** Bearer + access to `elderly_profile_id` (passed as a **query parameter**, not in the body).
- **Request body (`TaskIn`):** `title` (required, 1–160), `time_label` (default `""`, ≤40), `notes` (default `""`, ≤4000), `minutes` (optional, 0–1440; **computed from `time_label` when omitted**, invalid label → `0`), `active` (default `true`).
- **Response:** **201** `TaskOut {id, elderly_profile_id, title, time_label, notes, minutes, active, completed:false, completion:null}`.
- **Errors:** 401 / 403 / 404 (profile) / 422 (pydantic array `detail`, field key = last `loc` segment).

### 2.2 Task listing / daily checklist — `GET /api/v1/routines/tasks?elderly_profile_id={id}&day={YYYY-MM-DD}`

- **Auth:** Bearer + profile access.
- **`day` optional** — when omitted it resolves to **the elderly profile owner's local today** (`today_for_profile_owner`: `profile.user.timezone` IANA → app setting `Asia/Kolkata` → UTC). The caller's/browser's timezone is never used.
- **Response:** 200 `ChecklistOut {date, tasks: TaskOut[], completed_count, active_count}`.
  - Only `active = true` tasks, ordered by `(minutes, id)`.
  - Each `TaskOut` carries `completed: bool` and `completion: CompletionOut | null` where `CompletionOut = {id, task_id, completed_date, reported_at, verification_status}` — `reported_at` is a **naive UTC** instant.
- **Errors:** 401 / 403 / 404.

### 2.3 Task update — `PATCH /api/v1/routines/tasks/{task_id}`

- **Auth:** Bearer + access to the task's profile.
- **Request body (`TaskUpdate`):** all fields optional (partial update). If `time_label` is provided **without** `minutes`, `minutes` is recomputed server-side (`parse_minutes`).
- **Response:** 200 `TaskOut`, with `completion` reflecting **the owner-local today's** completion.
- **Errors:** 401 / 403 / 404 / 422.

### 2.4 Task deletion — `DELETE /api/v1/routines/tasks/{task_id}`

- **Auth:** Bearer + profile access.
- **Response:** 200 `{"detail": "Task deleted"}` — **hard delete**; completion records are removed by FK cascade (`ondelete="CASCADE"`, verified by `test_delete_task_removes_completion_records`).
- **Errors:** 401 / 403 / 404.

### 2.5 Task completion — `POST /api/v1/routines/tasks/{task_id}/completions?day={YYYY-MM-DD}`

- **Auth:** Bearer + profile access (**either role may report** — including on the elder's behalf).
- **Body:** none. **`day` optional** → owner-local today (same rule as §2.2).
- **Response:** **201** first time (`created: true`), **200** on an idempotent repeat (`created: false`); body `CompletionActionOut {task_id, date, completed: true, completion: CompletionOut, created, undone: false}`.
- **Record written:** `verification_status = "self_reported"` (always), `reported_at = utcnow()`, `reported_by_user_id = caller`.
- **Errors:** 401 / 403 / 404.

### 2.6 Completion undo — `DELETE /api/v1/routines/tasks/{task_id}/completions?day={YYYY-MM-DD}`

- **Auth:** Bearer + profile access. **`day` optional** → owner-local today.
- **Response:** 200 `CompletionActionOut {task_id, date, completed: false, completion: null, created: false, undone: bool}` — `undone: true` when a record existed, `false` when there was nothing to remove (idempotent; verified by `test_complete_and_undo`).
- **Errors:** 401 / 403 / 404.

### 2.7 Daily reports (EXIST — **out of scope this stage**)

`GET /reports`, `GET /reports/{day}`, `POST /reports/finalize` (201; repeat → 409; future local date → 422), `POST /reports/{day}/amendments` (201; not-finalized → 409). Documented here only for §5 context. **Not to be integrated.**

### 2.8 Backend tests covering the above

`backend/tests/test_tasks.py` — **11 tests**: create + minutes computation, validation errors, edit, delete, checklist sorting + `day` param, complete/undo idempotency, report status distinctions, previous-day list, past-report edit reflection, delete-cascade, access control (stranger 403 on PATCH/POST/GET/DELETE, unauthenticated 401, own caregiver may edit). Suite baseline: **103 passed** (unchanged since Stage 1; no backend edits since).

---

## 3. Integration gap analysis

### 3.1 Compatible (usable as-is)

- All six Stage 2 operations exist, are implemented, and are covered by tests: create, list-checklist, update, delete, complete, undo.
- Auth model matches the app: elderly = owner, caregivers = linked profiles; the Stage 1 `selectedProfileId` plumbing slots straight into `elderly_profile_id`.
- `request<T>({ query })` already supports the query-parameter contracts (`elderly_profile_id`, `day`).
- 422 → `fieldErrors` and status → `describeApiError` mappings already exist and are unit-tested.

### 3.2 Request/response shape mismatches

| # | Mismatch | Detail | Resolution |
|---|---|---|---|
| M1 | **Task id type** | Frontend `DailyTask.id: string` (`'task-1'`); backend `id: int` | Wire/domain split (Stage 1 pattern): wire `id: number`; domain id becomes numeric |
| M2 | **`elderly_profile_id` placement** | It is a **query param** on `POST /tasks` (and `GET /tasks`), *not* in the body | Service passes it via `query`; body mapper sends only `TaskIn` fields |
| M3 | **`day` param** | Optional query date; default is the **elder's** local day, not the browser's | Omit `day` for "today"; display the `date` the server returned; never compute a local date client-side |
| M4 | **Completion shape** | Frontend `Record<string, string>` (task id → ISO) vs backend `CompletionOut {id, task_id, completed_date, reported_at, verification_status}` | New mapper to domain `{reportedAt, status, ...}`; keyed by task id in the context |
| M5 | **`reported_at` is naive UTC** | `new Date('2026-12-20T10:30:00')` parses as *browser-local* → wrong displayed time outside UTC | Mapper appends `Z` (normalize to a real UTC instant) before display |
| M6 | **`minutes` rules differ** | Frontend `minutesFromTimeLabel`: invalid → `1440`; backend `parse_minutes`: invalid → `0` (e.g. `"Through the day"` → FE 1440 last / BE 0 first) | Always send `minutes` **explicitly alongside** `time_label` on create *and* patch, so the server never recomputes |
| M7 | **`titleByLang`** | Backend has a single `title` only; `titleByLang` exists only on mock seeds | API tasks render `title` in every language (`localized(undefined, lang, title)` already falls back); drop the edit-time `titleByLang` preservation logic in `TaskManagerPage` (only if Q4 retires the mock) |
| M8 | **`active` flag** | `GET /tasks` returns **only active** tasks; there is no endpoint that lists inactive ones | Keep hard-delete as the only removal path; **never** `PATCH active: false` from the UI (the task would vanish everywhere with no way back) |
| M9 | **False demo labels** | `rt.addedToast/updatedToast/removedToast` say "(demo only)"; `SimulatedPill "Mock data"`; `common.demoBanner`; `common.mockOnly` span | New/updated wording ×3 languages; remove live-screen chrome (Stage 1 precedent) |
| M10 | **Footer demo note** | `AppShell.isLiveScreen` is currently `'/profiles' \|\| '/appointments/setup'` — `/routine*` would show "nothing is saved online" on live screens | Extend `isLiveScreen` with `/routine` and `/routine/tasks` (leave `/routine/report` showing it — it stays demo, Q2) |
| M11 | **States** | No loading/error/empty/no-profile/no-selection states exist (mock always renders) | New context with explicit `idle/loading/error/ready` + the Stage 1 gate banners |
| M12 | **`resetDay`** | Bulk "undo everything today" has **no backend endpoint** | Q3 decision |
| M13 | **Consumers** | Dashboard progress/attention and the report tab read the mock state → would contradict a live checklist | Q1 / Q2 decisions |

### 3.3 Date/timezone mismatches

- Frontend knows only the fixed `DEMO_TODAY` (1 Nov 2026); backend returns the elder's **real** local date. The checklist header currently shows no date — if we display one, it must come from the response `date` (Q5).
- The report tab's fixed date stays (it remains a demo, Q2).
- Completion instants: store/display in UTC-normalized form (M5); the elder's `completed_date` label is timezone-independent (backend rule: local-date labels are never converted).

### 3.4 Authorization concerns

- See §4 — no gaps; the frontend must simply always pass `selectedProfileId` (never a hardcoded id, never a silent first-row pick).

### 3.5 Changes required in existing API client / types / mappers

- `client.ts` — **no changes** (query + methods already sufficient).
- `errors.ts` — **no changes** (422 `fieldErrors` keys will be `title`, `time_label`, `minutes`).
- `types.ts` / `mappers.ts` — add wire task types + task/completion/checklist mappers + the UTC normalization (M1/M4/M5).
- New `src/api/routines.ts` service module — no duplicated fetch logic (all through `request<T>`).

---

## 4. Authorization and timezone findings

**Authorization (verified in `deps.py` + `test_task_and_report_access_control`):**

- 401 — missing/invalid/expired Bearer token (`"Not authenticated"` / `"Invalid or expired token"`).
- 403 — authenticated but neither owner nor linked caregiver (`"You are not authorized to access this profile"`); stranger caregiver and stranger elderly both blocked on every task/completion route.
- 404 — unknown `elderly_profile_id` or `task_id`.
- 422 — pydantic validation (array `detail`; field key = last `loc` segment → usable directly as `fieldErrors`).
- **No role gate:** elderly *and* linked caregivers may create, edit, delete, complete and undo — tests confirm a family caregiver editing tasks and reporting completions on the elder's behalf. The current UI (both roles see all tabs) therefore needs no role split.
- **Multi-profile caregivers:** every routine call must carry `SetupDataContext.selectedProfileId` (elderly → their own single profile; caregiver → explicit choice only, persisted in `care-selected-profile`, revalidated against the fetched list — no silent pick). The checklist context must be **keyed by profile id** (Stage 1 tagged-state pattern) so a slow response can never surface the previous profile's tasks.
- Completion provenance: `reported_by_user_id = caller` — a caregiver's tap is recorded as the caregiver's report; the UI badge `rt.reportedAt` ("(by you)") stays accurate for whoever tapped.

**Timezone (verified in `timezones.py` + `test_checklist_sorted_by_minutes`):**

- "Today" = **the elderly profile owner's IANA local day** (`users.timezone`), falling back to the app setting (`Asia/Kolkata`) then UTC. A caregiver in another timezone still sees the elder's local day.
- When `day` is omitted the server resolves it; the response echoes the resolved `date` — the frontend should trust and display that value rather than computing anything locally.
- Instants (`reported_at`, `created_at`) are naive UTC; stored dates (`completed_date`) are local-date labels that are never converted.
- No frontend timezone logic is required beyond M5 (treat `reported_at` as UTC).

---

## 5. Historical completion and data integrity findings

| Requirement | Backend support | Evidence |
|---|---|---|
| **Completion records the actual timestamp** | `TaskCompletion.reported_at` defaults to `utcnow()` at insert; returned in every `CompletionOut` | `models/routine.py:64-66`; `test_complete_and_undo` asserts `reported_at is not None` |
| **Undo correctly updates state** | `DELETE …/completions` removes the `(task, date)` row; response `completed:false, undone:true`; repeat call `undone:false` (idempotent) | `services/routines.py:148-160`; `test_complete_and_undo` |
| **Refresh does not erase completions** | Server-side SQLite (`backend/care_compass.db` via `settings.database_url`); unique `(task_id, completed_date)` constraint; idempotent re-complete returns existing row | `models/routine.py:54-66`; `database.py`. *Today's frontend mock **does** lose taps on refresh — that is precisely the gap Stage 2 closes.* |
| **Elder's local timezone interpretation** | `day` default = `today_for_profile_owner(profile)` (elder's IANA zone); caller's zone never used; response echoes resolved `date` | `timezones.py:78-85`; `test_checklist_sorted_by_minutes` asserts `body["date"] == elder's local day` |
| **Clearly self-reported, not verified** | `verification_status` is always `"self_reported"` (`VERIFICATION_SELF_REPORTED`); `VERIFICATION_VERIFIED` is never written by any code path; reports separate `self_reported` / `verified` / `not_reported` | `services/routines.py:1-6, 136-145`; `test_report_distinguishes_self_reported_from_missing` asserts `"verified" not in statuses`. Frontend already has `rt.selfReportNote`, `rt.reportFootnote`, `rt.notReported` — must stay honest after wiring |
| **Historical snapshots unchanged by later edits** | Finalized reports are frozen payloads (sha256 `content_hash`, insert-only, single-transaction, repeat finalize → 409, corrections append-only via amendments); every read of a finalized date serves the snapshot | `services/reports.py` docstring + `finalize_report`/`report_payload`; `test_reports.py` |

**Integrity caveats to be aware of (current, tested, backend behavior — no action this stage):**

1. **Immutability begins at finalization.** *Provisional* (not yet finalized) dates are regenerated from current records and **do** reflect later task edits (`test_current_behavior_past_report_reflects_task_edits`).
2. **Deleting a task cascades its completion records** (`test_delete_task_removes_completion_records`) — for non-finalized dates, that history disappears. This is the documented design ("hard-delete; explicit finalization freezes history"); Stage 2 does not touch reports, but the checklist UI's delete-confirm copy (`rt.deleteConfirm`) could honestly warn that past completions go with it (optional copy tweak, Q-note in §10).
3. No background scheduler exists — finalization is an explicit action (irrelevant to Stage 2 scope).

---

## 6. Missing endpoints

**None required for the approved Stage 2 scope.** Every operation the checklist + task manager needs exists and is tested.

Notable absences (by design, not blockers):

- **Bulk "reset the day"** — no endpoint to undo all completions for a date; would require N × `DELETE …/completions` (destructive; see Q3).
- **List inactive tasks** — `GET /tasks` filters `active = true`; inactive tasks are unreachable (avoid `active: false` in the UI, M8).
- **Per-task completion history across dates** — only per-`day` checklist reads exist (sufficient; `day` accepts any date).
- **Report endpoints** — exist but are explicitly out of scope this stage.

**No backend changes, no migrations, no new endpoints are proposed.**

---

## 7. Exact files expected to change

**New files (2):**

| File | Purpose |
|---|---|
| `src/api/routines.ts` | Services: `fetchChecklist`, `createTask`, `updateTask`, `deleteTask`, `completeTask`, `undoCompletion` — all via `request<T>` |
| `src/state/RoutineDataContext.tsx` | API-backed checklist context: keyed by `selectedProfileId`, explicit `idle/loading/error/ready`, mutations with per-action errors, reload (Stage 1 D4/D12 pattern) |

**Modified files (15, pending the §10 decisions):**

| # | File | Change | Depends on |
|---|---|---|---|
| 1 | `src/api/types.ts` | Wire types (`WireTaskOut`, `WireChecklistOut`, `WireCompletionOut`, `WireCompletionActionOut`, create/update inputs) + domain inputs | — |
| 2 | `src/api/mappers.ts` | `toTaskCreateBody` / `toTaskUpdateBody` (always send `minutes`, M6), checklist/completion mappers, UTC normalization (M5) | — |
| 3 | `src/api/mappers.test.ts` | New mapper cases (pure) | — |
| 4 | `src/api/routines.test.ts` (new, optional) | Pure query/param helpers if extracted | — |
| 5 | `src/App.tsx` | Mount `RoutineDataProvider` **inside** `SetupDataProvider` (needs `selectedProfileId`) | Q7 |
| 6 | `src/features/routine/RoutinePage.tsx` | API checklist, complete/undo with per-action errors, loading/error/no-profile/no-selection/empty gates, honest labels, remove live-screen mock chrome, `reported_at` from API | Q3, Q5 |
| 7 | `src/features/routine/TaskManagerPage.tsx` | API CRUD, real toasts, 422 field errors (`title`/`time_label`), remove demo banner/mock span, drop `titleByLang` logic (M7) | Q4 |
| 8 | `src/components/layout/AppShell.tsx` | `isLiveScreen` += `/routine`, `/routine/tasks` (keep `/routine/report` demo) | Q2 |
| 9 | `src/features/dashboard/DashboardPage.tsx` | Routine-card badge + attention count source | Q1 |
| 10 | `src/features/routine/RoutineReportPage.tsx` | Possibly unchanged, or relocate its mock source | Q2 |
| 11 | `src/state/AppState.tsx` | Retire `tasks/completions/addTask/updateTask/removeTask/toggleCompletion/resetDay` | Q4 |
| 12 | `src/data/mockData.ts` | Retire `mockTasks` / `mockCompletions` | Q4 |
| 13 | `src/data/types.ts` | `DailyTask` shape (numeric id, drop `titleByLang`?) | Q4 |
| 14 | `src/config/app.ts` | Remove `DEMO_TODAY_ISO` (only consumer is `mockCompletions`); `DEMO_TODAY` stays for the report tab | Q4, Q2 |
| 15 | `src/i18n/translations.ts` | New keys (states, gates, honest toasts, optional date label) × en/hi/bn; fix "(demo only)" texts | — |

**Untouched:** `RoutineTabs.tsx`, all of `backend/**`, `src/api/client.ts`, `src/api/errors.ts`, `SetupDataContext.tsx`, appointments/profiles/companion/help features, no new dependencies, no migrations.

---

## 8. Proposed implementation sequence

| Step | Work | Files |
|---|---|---|
| **1** | **API layer** — wire/domain types, mappers (M1/M2/M5/M6), `routines.ts` services, unit tests | `types.ts`, `mappers.ts`, `mappers.test.ts`, `routines.ts`, (`routines.test.ts`) |
| **2** | **`RoutineDataContext`** — fetch checklist keyed by `selectedProfileId` (omit `day`; trust response `date`), explicit statuses, tagged results, `complete/undo/create/update/delete` actions with per-action error capture, `reload()` for retry | new `RoutineDataContext.tsx`, `App.tsx` |
| **3** | **Checklist integration** (`RoutinePage`) — gates (loading / error+retry / no-profile / no-selection / empty / ready), complete + undo (server-confirmed, per-action toast/error, no false "saved" on failure), `reported_at` UTC badge, remove `SimulatedPill` + (Q3) `resetDay`, keep self-report note | `RoutinePage.tsx`, `AppShell.tsx` |
| **4** | **Task manager integration** (`TaskManagerPage`) — list/create/update/delete via API, 422 → field errors, 404/403 → banner, real toasts, remove `common.demoBanner`/`common.mockOnly`, keep `rt.recurNote` + delete confirm (M8: hard-delete only) | `TaskManagerPage.tsx` |
| **5** | **Consumers** — apply Q1 (dashboard) and Q2 (report tab) decisions | `DashboardPage.tsx`, `RoutineReportPage.tsx` (per decision) |
| **6** | **Retire setup-of-routine mock seeds** — per Q4: `mockTasks`/`mockCompletions`, AppState task API, `DailyTask` adjustments, `DEMO_TODAY_ISO` | `AppState.tsx`, `mockData.ts`, `types.ts`, `config/app.ts` |
| **7** | **Translations** — new keys + honest wording in **en / hi / bn** (all three blocks must match; `tsc` enforces) | `translations.ts` |
| **8** | **Verification** — gates, backend pytest, live API smoke, manual scenarios, write `PHASE3_STAGE2_IMPLEMENTATION_REPORT.md`, stop for review | (report) |

Sequencing notes: Steps 1–2 are independent of all §10 decisions; steps 3–4 depend only on Q3/Q5/Q7; steps 5–6 are fully blocked on Q1/Q2/Q4.

---

## 9. Testing strategy

### 9.1 Automated

- **Unit (frontend, pure — no DOM):** mappers — create/update bodies always carry `minutes` (M6), checklist wire→domain mapping, completion mapping with **UTC normalization** (M5: `…T10:30:00` → `…Z`), id type (M1); service query building (`elderly_profile_id`, `day` omission). Target: +8–12 tests over the Stage 1 baseline of 39.
- **Gates:** `npm run typecheck` · `npm run lint` · `npm test` · `npm run build` — all green, zero warnings.
- **Backend:** `.\.venv\Scripts\python.exe -m pytest -q` from `backend/` → **103 passed** (no backend changes; regression only).
- **No backend modifications, no migrations** (scope §6).

### 9.2 Live API smoke (scripted, Stage 1 `stage1_smoke.py` pattern — new `stage2_smoke.py` in temp, not in the repo)

Against `127.0.0.1:8001`: create task (201 + query-param contract) → checklist shows it sorted (200 + `date` = elder's local day) → complete (201 `created:true`, `self_reported`, `reported_at` present) → repeat complete (200 `created:false`) → undo (200 `undone:true`) → undo again (`undone:false`) → PATCH with `time_label`+`minutes` (no reorder surprise) → **401** no token, **403** stranger, **404** unknown profile/task, **422** empty title → delete throwaway task (200, cascade confirmed on a throwaway row only). Caregiver token completes on the linked profile (role parity).

### 9.3 Manual browser scenarios (to perform at implementation time — listed here, not yet performed)

1. **Elderly checklist loads** — loading state → real tasks; progress matches `completed_count`.
2. **Complete + undo** — badge appears with time, count updates, undo reverses; server row appears/disappears (verified via a second GET).
3. **Refresh persistence** — reload keeps completions (the core Stage 2 fix) and the selected profile.
4. **Caregiver multi-profile** — no selection → explicit gate on `/routine` (no silent first pick); select on Profiles → checklist switches to that profile; no cross-profile task leak; refresh keeps selection.
5. **Caregiver CRUD** — add (appears sorted), edit, delete (confirm modal) with real toasts; all survive refresh.
6. **Elderly CRUD** — same flows as owner (role parity).
7. **Empty state** — profile with zero tasks → `rt.empty`.
8. **No-profile elderly** — banner + link to `/profiles` (reuse `ap.noProfile*`).
9. **Error + retry** — backend stopped → error banner with retry (honest failure, no fake success); restart → retry works.
10. **Timezone spot-check** — response `date` equals the elder's local day (not the browser's), e.g. compare against `users.timezone`.
11. **Honest labels** — no "(demo only)" toasts, no "Mock data" pill on live routine screens, footer note hidden on `/routine` + `/routine/tasks` but still present on `/routine/report`; self-report wording intact (no "verified" claims).
12. **Regression** — Stage 0/1 flows (login/logout, profiles, appointments setup), report tab still renders (Q2), dashboard per Q1, companion/appointments untouched; backend pytest green.

*Honesty note: this inspection performed no manual testing; §9.3 is the plan. Error-branch simulation (scenario 9) will be genuinely performed at implementation (Stage 1 skipped live error simulation — this time the backend can simply be stopped).*

---

## 10. Questions / decisions requiring approval

**Q1 — Dashboard task numbers.** `DashboardPage` shows a routine-card progress badge and an attention-list entry computed from the *mock* tasks. Once the checklist is live these would contradict it.
- **(a) Recommended:** source both from the API checklist (selected profile; loading → `—`/hide, error → hide badge, no profile/selection → hide) — consistent with Stage 1's honest-states rule.
- (b) Keep the dashboard on mock data (explicitly inconsistent until a later stage).
- (c) Remove the progress badge + attention entry from the dashboard.

**Q2 — Family report tab (`/routine/report`).** Daily *report endpoints* are out of scope, but the tab currently renders from the same mock task state that Step 6 would retire.
- **(a) Recommended:** keep the tab exactly as it is **demo** — relocate its mock source (a local `mockTasks`/`mockCompletions` copy inside the report feature or a demo-only module) so `AppState` can retire task state; tab keeps its "sample report" wording, `SimulatedPill` and footer note; `AppShell.isLiveScreen` does **not** include `/routine/report`.
- (b) Re-render the tab from live checklist data without report endpoints (the page then stops being a "sample" — wording changes; blurs the "no reports integration" line).
- (c) Leave the tab reading `AppState` → forces `mockTasks`/`mockCompletions` to stay in `AppState` (limits Q4).

**Q3 — "Start the day again" (`rt.resetDay`).** The button wipes all of today's completions. There is no bulk-undo endpoint, and with real data it would destroy real records.
- **(a) Recommended:** remove the button from the live checklist (its copy/toast can be retired with it).
- (b) Implement as sequential per-task `DELETE …/completions` behind a strong confirm dialog (destructive; N requests).
- (c) Keep the button but disabled with an explanatory tooltip (adds UI noise).

**Q4 — Mock-retirement scope.** Depends on Q1/Q2:
- If Q1(a) + Q2(a): retire `mockTasks`, `mockCompletions`, the whole task/completion slice of `AppState`, `DailyTask.titleByLang`, and `DEMO_TODAY_ISO` — recommended.
- If either consumer stays on mock: those seeds remain, documented as report/dashboard-demo-only (like Stage 1 kept `mockCycle`).

**Q5 — Show the elder's local date on the checklist header?**
- **(a) Recommended:** yes — display the `date` returned by `GET /tasks` (new key ×3 languages); `day` is always omitted for "today".
- (b) No date display (status quo), simplest.

**Q6 — Delete-confirm copy.** Deleting a task also deletes its completion history for non-finalized dates (§5.2). Approve extending `rt.deleteConfirm` to warn about this (×3 languages), or keep the current short copy?

**Q7 — New context placement/name.** `RoutineDataProvider` mounted **inside** `SetupDataProvider` in `App.tsx` (it needs `selectedProfileId`), named `src/state/RoutineDataContext.tsx` (Stage 1 D4 pattern — a dedicated context, mock `AppState` untouched for cycles). Approve, or prefer folding checklist state into `SetupDataContext`?

**Q8 — Completion toggle strategy (implementation detail, for awareness).** Recommended: apply the server's response after `POST`/`DELETE …/completions` resolves (no optimistic flip) with a per-action error toast on failure — keeps "reported at" timestamps and counts truthful; alternatively optimistic flip + rollback. No action needed unless you object.

---

*Inspection complete — stopping here for review. Implementation will not begin until explicitly instructed.*
