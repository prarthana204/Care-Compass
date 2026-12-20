# Phase 3 — Stage 3 Inspection: Daily Report Integration (Read-Only)

**Type:** Read-only inspection. No project files were modified; this document is the only file created.
**Preceded by:** Stage 0 (`a02513c`, `2d8f6b5`), Stage 1 (`9d931fa`), Stage 2 (committed & pushed after review).
**Goal:** Connect the Family Report feature to real backend daily report snapshots so caregivers can see what tasks were completed and missed by the elderly person.

---

## 1. Frontend findings

### 1.1 The current report page and its components

| File | Role |
|---|---|
| `src/features/routine/RoutineReportPage.tsx` (139 lines) | The entire Family Report tab (`/routine/report`) — a single component, fully demo |
| `src/features/routine/RoutineTabs.tsx` | Shared sub-nav (My day / Task setup / Family report) — no change needed |
| `src/data/demoRoutine.ts` | Demo-only sample data (`demoRoutineTasks`, `demoRoutineCompletions`) imported **only** by the report page |
| `src/config/app.ts` | `DEMO_TODAY` (localized demo date, also used by the dashboard — D8) and `DEMO_TODAY_ISO` (`2026-11-01`, used only by `demoRoutine.ts`) |
| `src/App.tsx` line 63 | Route `routine/report` inside `RequireAuth`, under `SetupDataProvider` → `RoutineDataProvider` |
| `src/components/layout/AppShell.tsx` lines 54–57 | `isLiveScreen` does **not** include `/routine/report` → the footer demo note ("Nothing is emailed, called or saved online") currently shows on the report tab (correct while demo; must flip after go-live) |

### 1.2 How the sample/demo report is generated

Purely client-side, no API at all:

- Tasks: `demoRoutineTasks` (7 hardcoded tasks with `titleByLang` en/hi/bn, `minutes`, `timeLabel`, `notes`).
- Completions: `demoRoutineCompletions` — a `Record<taskId, isoTimestamp>` with three fixed taps on `DEMO_TODAY_ISO`.
- `RoutineReportPage` sorts tasks by `minutes`, splits them into `reported` / `missing` by presence in the completions map, and renders summary tiles + one list.
- Header date: `localized(DEMO_TODAY, lang)` — always "Sunday, 1 November 2026", never a real date.
- "Generated at 9:00 PM — sample data" is a hardcoded string (`rt.reportGenerated`).

### 1.3 Where demo report data is stored

`src/data/demoRoutine.ts` (created in Stage 2, Q2/Q4). It is the only consumer of `DailyTask` + `titleByLang` (besides the `data/types.ts` definitions themselves) and the only consumer of `DEMO_TODAY_ISO`.

### 1.4 Report dates and historical reports selection

**There is none.** The page shows a single fixed demo date. No date picker, no history list, no notion of past days.

### 1.5 How summary, completed and missed tasks are displayed

- Summary: three tiles — `rt.reportSummaryReported` (success tone), `rt.reportSummaryMissing` (warning), `rt.reportSummaryTotal` (info) — computed client-side from the demo arrays.
- Rows: one list sorted by `minutes`; each row shows `timeLabel`, localized title, a status line (`rt.reportStatus.reported` "Reported complete at {time} (self-reported)" or `rt.reportStatus.missing`), and a badge (`rt.reported` / `rt.notReported`).
- Honest-label elements that must survive: `rt.reportFootnote` banner ("…has not been independently verified") and `rt.selfReportNote`.
- Extras: `SimulatedPill` (`common.mockOnly`), demo `Banner` (`common.demoBanner`), and a simulated "Share report" button that only fires `rt.reportShareToast`.

### 1.6 How the selected elderly profile is obtained

`useSetupData()` from `src/state/SetupDataContext.tsx` (Stage 1 rules, unchanged):

- `status` / `loadError` / `profiles` / `selectedProfileId` / `profile` / `reload`.
- Elderly accounts: their own profile is always selected implicitly (API only returns it).
- Caregivers: explicit selection persisted in `localStorage` (`care-selected-profile`), never auto-picked; `selectedProfileId === null` → "Choose a profile" gate.
- The report page currently reads only `profile?.name` (for the name badge) and falls back to `user?.name`.

### 1.7 How caregiver and elderly roles are handled

- The page has **no role gating** — both roles render identical content.
- `useAuth().user` is used only for display-name fallback.
- This matches the backend: report read/finalize/amend authorization is **owner OR linked caregiver** (no role gate) — see §4.
- TaskManagerPage's `canManage` pattern (`profile !== null && checklist ready`) exists only because the backend has no role gate for task management; for reports the equivalent is simply "profile selected".

### 1.8 Existing reusable API services, contexts, types, mappers

| Reusable asset | Relevance to Stage 3 |
|---|---|
| `src/api/client.ts` `request<T>()` | Query params + method + body + error normalization (already used by `routines.ts`) |
| `src/api/errors.ts` | `describeApiError` already maps 401/403/404/**409**/422/network → localized keys (`api.errConflict` exists for repeat-finalize) |
| `src/api/routines.ts` | Existing service file to extend (currently 6 task/completion calls; **no report calls exist** — grep for `/routines/reports` in `src/` returns nothing) |
| `src/api/types.ts` / `mappers.ts` / `mappers.test.ts` | Stage 2 patterns: wire + domain types, `toUtcInstant` (naive UTC → `Z`), `sortChecklistTasks`, test conventions |
| `src/state/RoutineDataContext.tsx` | Provides `checklist.date` — the **backend-resolved elder-local today** (ideal default date for the report), plus the established gate/status patterns. Report data itself does **not** belong here (single-page concern) |
| `src/state/SetupDataContext.tsx` | Profile gates (loading/error/no-profile/no-selection) — reuse the RoutinePage gate ladder verbatim |
| `src/i18n/format.ts` `formatChecklistDate` | Formats a backend `YYYY-MM-DD` calendar date (no timezone math) — reuse for report dates |
| UI kit | `PageHeader`, `Card`, `Badge`, `Banner`, `Button`, `LoadingRow`, `RoutineTabs`, `buttonStyles` |
| Gate ladder | `RoutinePage.tsx` lines 84–120 (setup loading → setup error → no-profile → no-selection → feature loading → feature error → ready) is the template for the report page |

### 1.9 Exact frontend files that will need changes

See §8 for the full list. Summary: `RoutineReportPage.tsx` (rewrite), `api/routines.ts`, `api/types.ts`, `api/mappers.ts`, `api/mappers.test.ts`, `i18n/translations.ts`, `i18n/format.ts` (small helper), `components/layout/AppShell.tsx` (footer flip, after verification), and post-verification cleanup of `data/demoRoutine.ts` (+ possibly `data/types.ts`, `config/app.ts`).

---

## 2. Backend report API inventory

All report endpoints live on the **routines router** (`backend/app/routes/routines.py`, prefix `/api/v1/routines`; registered in `main.py` — there is no separate reports router). Services: `backend/app/services/reports.py` (finalization/amendments/payload) and `backend/app/services/routines.py` (generation/listing). Model: `backend/app/models/report.py`. Schemas: `backend/app/schemas/routines.py`.

**Every endpoint below was verified in code and in the test suite** (`tests/test_reports.py`, `tests/test_tasks.py` report tests, `tests/test_permissions.py`) — none is assumed from its name.

### 2.1 `GET /api/v1/routines/reports` — historical report listing

| Aspect | Verified behavior |
|---|---|
| Auth | Bearer token required → **401** without/invalid; `_require_profile_access` → **404** unknown profile, **403** not owner/not linked |
| Query params | `elderly_profile_id` (required int); `start`, `end` (optional `date`) |
| Defaults | When either is omitted, both default to **elder-local today − 29 days → elder-local today** (`default_report_range`) |
| Response | `200 list[ReportSummaryOut]` = `[{date, completed, total, finalized}]`, sorted **newest first** |
| Content rules | Finalized dates carry their **frozen snapshot summary** and `finalized: true`; non-finalized dates are derived from completion activity — `completed` = count of completion rows that day, `total` = **current** active-task count (live approximation, not that day's task count) |
| Inclusion rule | A date appears **only** if it has ≥1 completion that day **or** a finalized snapshot. A day with tasks but zero taps and no snapshot is **not listed** |
| Errors | 401 / 403 / 404 / 422 (malformed `start`/`end`) |

### 2.2 `GET /api/v1/routines/reports/{day}` — one date's report

| Aspect | Verified behavior |
|---|---|
| Auth | Bearer → 401; profile access → 404 unknown profile / 403 unlinked (stranger tests assert 403) |
| Params | Path `day` (required `YYYY-MM-DD`); query `elderly_profile_id` (required) |
| Response | `200 ReportOut` (structure below) |
| No report exists | **Never 404.** If no snapshot exists, a **provisional** report is generated from current records: `finalized: false`, `finalized_at/finalized_by/schema_version/content_hash = null`, `amendments = []` |
| Future date | Allowed (no server-side check on GET) — returns a provisional report containing every currently-active task created before that future local-day cutoff. Finalization (2.3) **does** reject future dates |
| Errors | 401 / 403 / 404 / 422 (bad date format) |

`ReportOut` (verified in `schemas/routines.py` + `test_snapshot_payload_contains_required_content`):

```
date              date        — elder-local calendar date
timezone          str         — IANA zone the date was read in (e.g. "Asia/Kolkata")
generated_at      datetime    — naive UTC
summary           dict        — {total, completed, missing, self_reported, verified}  (all ints)
rows              list[ReportRowOut] — ordered by (minutes, id), same as checklist
  task_id         int
  title           str         — frozen title (as of generation/finalization)
  time_label      str
  notes           str
  status          str         — "self_reported" | "verified" | "not_reported"
  reported_at     datetime|null — naive UTC
  reported_by     str|null    — reporting user's display name
  reported_by_user_id int|null
finalized         bool
finalized_at      datetime|null — naive UTC
finalized_by      str|null    — name of the finalizing user
schema_version    int|null    — currently 1
content_hash      str|null    — sha256 of canonical payload (integrity fingerprint)
amendments        list[{id, report_date, reason, recorded_by, created_at}] — [] when provisional
```

Provisional generation rules (`services/routines.py generate_report`):

- Rows = every **active** task created on/before the local end of `day` (`created_at <= local_day_end_utc`) **plus** any task with a completion recorded on `day` (even if deactivated later) — ordered `(minutes, id)`.
- A task created **after** that date never appears in that date's report (tested).
- `completed` = rows with `status != "not_reported"`; `verified` counted separately — the backend **never produces `verified`** in this phase (no verification flow exists; `summary.verified` is always 0).

### 2.3 `POST /api/v1/routines/reports/finalize` — freeze a snapshot

| Aspect | Verified behavior |
|---|---|
| Auth | Bearer → 401; profile access → 404 / 403 (stranger = 403, both elder and caregiver strangers tested) |
| Params | Query `elderly_profile_id` (required); `day` (optional) — **defaults to elder-local today** in the elder's timezone |
| Response | **201** `ReportOut` — the finalized payload (`finalized: true`, hash, finalizer name, amendments `[]` initially) |
| Repeat finalize | **409** with a detail string pointing at the amendments endpoint — snapshot never silently overwritten (service check + unique `(profile, date)` constraint; concurrent race also 409 via `IntegrityError`) |
| Future local date | **422** `"Cannot finalize a report for a future local date"` |
| Who | Elderly owner **or** linked caregiver (no role gate — tested for both) |
| Transaction | Single commit writes the whole snapshot; insert-only, never partially written |
| Errors | 401 / 403 / 404 / 409 / 422 |

### 2.4 `POST /api/v1/routines/reports/{day}/amendments` — append a correction

| Aspect | Verified behavior |
|---|---|
| Auth | Bearer → 401; profile access → 404 / 403 |
| Body | `{reason: string}` — required, `min_length=1`, `max_length=2000` → 422 keyed `reason` if invalid |
| Response | **201** `{id, report_date, reason, recorded_by, created_at}` |
| Not finalized | **409** "This report is not finalized yet — only finalized reports have an immutable snapshot to correct" |
| Snapshot effect | **None** — amendments are a separate append-only table; tests assert summary/rows untouched |
| Errors | 401 / 403 / 404 / 409 / 422 |

### 2.5 Endpoints that do **not** exist

- No `PUT/PATCH/DELETE` on snapshots or amendments anywhere (grep for `update(DailyReportSnapshot` / `delete(DailyReportSnapshot` / `.payload =` → **no matches**).
- No `GET /reports/{day}/amendments` (amendments are embedded in `ReportOut.amendments`).
- No "today's report" shortcut (the `{day}` path is required — the client must resolve the elder-local date).
- No report export/share/send endpoint.
- No scheduler, cron, APScheduler, Celery or background finalization anywhere in `backend/` (verified by grep; `services/reports.py` and the route docstring both state this explicitly).

---

## 3. Historical snapshot and immutability findings

### 3.1 What the snapshot preserves (verified against model + tests)

`daily_report_snapshots.payload` is a complete frozen copy (schema version 1):

| Requirement | Preserved? | Where |
|---|---|---|
| Task title | ✅ | `rows[].title` (copy at finalization) |
| Scheduled time | ✅ | `rows[].time_label` |
| Task notes | ✅ | `rows[].notes` |
| Completion status | ✅ | `rows[].status` |
| Completion timestamp | ✅ | `rows[].reported_at` (naive UTC) |
| Reporting user | ✅ | `rows[].reported_by` + `reported_by_user_id` (provenance tested: caregiver tap preserved) |
| Verification status | ✅ | `rows[].status` + `summary.self_reported` / `summary.verified` |
| Elderly timezone | ✅ | top-level `timezone` column + payload |
| Completed / missed counts | ✅ | `summary.completed` / `summary.missing` (missed tasks stay in the snapshot as `not_reported` — tested) |
| Generation + finalization timestamps | ✅ | `generated_at`, `finalized_at` (+ `finalized_by`) |
| Integrity | ✅ | `content_hash` = sha256 of canonical JSON; `schema_version` |

### 3.2 Immutability guarantees (verified in `test_reports.py`)

- **Insert-only:** no code path updates or deletes snapshots or amendments (service-layer grep confirmed; docstrings state it; unique constraint `uq_daily_report_snapshot_date` backs it).
- Task **edit / rename / reschedule / deactivate / delete after finalization** → frozen report unchanged (tested end-to-end).
- **Backdated completion after finalization** → frozen report unchanged (tested).
- **Repeat finalization** → 409, original never overwritten (tested; live records changed in between to prove no overwrite).
- **Corrections** go to `daily_report_amendments` (append-only); the original summary/rows stay byte-identical (tested).
- The **list endpoint** shows a finalized date's frozen counts even after live records change (tested).
- A **provisional (unfinalized) report is mutable by design** — it regenerates from current records on every read (documented by `test_current_behavior_past_report_reflects_task_edits`). This is the key distinction the UI must make visible.

### 3.3 Completed vs. missed vs. self-reported vs. verified

- **Completed** = `status != "not_reported"` (`self_reported` or `verified`).
- **Missed** = `status == "not_reported"` (task scheduled, no completion that day).
- **Self-reported** = `status == "self_reported"` — the normal and only produced state (a tap by the elder or a caregiver acting for them; `reported_by` names who tapped).
- **Independently verified** = `status == "verified"` — **never produced by this backend phase** (`summary.verified` is always 0; tests assert `"verified" not in statuses` and `summary["verified"] == 0`).
- **Rule for the UI:** render the backend's `status` honestly; show an "independently verified" badge **only** when the backend actually returns `verified`. Never infer verification from anything else; keep the existing footnote (`rt.reportFootnote`) stating taps are not independently verified.

---

## 4. Authorization findings

| Concern | Verified rule |
|---|---|
| Authentication | `get_current_user` on all report endpoints → **401** for missing/invalid token |
| Profile access | `_require_profile_access` → profile exists? **404** : `user_can_access_profile` ? pass : **403** |
| Who may access | Owner (`profile.user_id == user.id`) **or** a linked caregiver (`caregiver_links` row) — `deps.py user_can_access_profile` |
| Caregiver read/finalize/amend | ✅ Allowed for **linked** profiles only (tests: linked caregiver finalize → 201; stranger caregiver → 403) |
| Elderly read/finalize/amend | ✅ Allowed for their **own** profile (elderly finalize → 201 tested); other elders' profiles → 403 |
| Role gate | **None** — authorization is purely relationship-based (owner/linked). Both roles behave identically at the API level |
| Cross-profile isolation | A caregiver linked to profiles A and B can only pass A/B; unknown ids → 404, unlinked → 403 (tested in `test_permissions.py`) |
| Frontend alignment | The report page must keep using `selectedProfileId` from `SetupDataContext` (never a hardcoded id) — the same Stage 1 rule as Stage 2 |

---

## 5. Timezone and date handling

| Aspect | Verified behavior | UI implication |
|---|---|---|
| Report `date` | Elder's **local** calendar date (`profile.user.timezone`, fallback app setting `Asia/Kolkata`) | Display with `formatChecklistDate` (parses as calendar date — no tz math, Stage 2 Q5 rule) |
| Default `day` on finalize | Elder-local today when omitted | Frontend should preselect elder-local today |
| List default range | Elder-local today − 29d → today | Call the list without `start`/`end` |
| Instants (`generated_at`, `finalized_at`, `reported_at`, `created_at`) | **Naive UTC** (no offset/Z in JSON) | Append `Z` before `new Date()` — reuse Stage 2 `toUtcInstant` (proven: 11:13 UTC rendered "4:43 PM") |
| Snapshot `timezone` | Stores the IANA name used | Can be displayed or ignored; never used for date math |
| Resolving "today" in the UI | Backend echoes elder-local `checklist.date` in `RoutineDataContext`; no endpoint returns report-today directly | Default date = `checklist.date` when ready; fallback: compute from `profile.timezone` via `Intl.DateTimeFormat('en-CA', { timeZone })` (new tiny helper). **Never** the browser's local date (would break for caregivers in other zones) |
| Future dates | GET allows them (would show all current tasks); finalize rejects with 422 | Cap the date input at elder-local today |
| Date formatting | `localized(DEMO_TODAY)` currently | Replace with `formatChecklistDate(report.date, lang)` |

---

## 6. Integration gaps

### 6.1 Missing API services / types / mappers (frontend)

- `src/api/routines.ts`: no `fetchReportSummaries`, `fetchReport`, `finalizeReport`, (optional `recordAmendment`).
- `src/api/types.ts`: no wire types (`WireReport`, `WireReportRow`, `WireReportSummary`, `WireAmendment`) or domain types (`Report`, `ReportRow`, `ReportSummary`, `ReportAmendment`).
- `src/api/mappers.ts`: no report mappers (naive-UTC normalization for 4 timestamp fields, summary passthrough, status narrowing).
- `src/api/mappers.test.ts`: no report tests.

### 6.2 Request/response mismatches

None at the contract level — the existing `request<T>()` client already supports query params, methods and JSON bodies. Mismatches to handle in mappers:

- Timestamps are naive UTC → must append `Z` (Stage 2 pattern).
- `summary` is a `dict[str, int]` with five keys — map to a typed object; do **not** recompute counts client-side (server is authoritative).
- `status` is a free string → narrow safely (`self_reported` / `not_reported` shown as-is; `verified` only if literally present).

### 6.3 Date / timezone mismatches

- Current page: fixed `DEMO_TODAY` ("1 November 2026") — must become the backend's elder-local `report.date`.
- No date selection exists at all (see §1.4) — must be built.
- `rt.reportGenerated` ("Generated at 9:00 PM — sample data") has no real counterpart; real timestamps are `generated_at` / `finalized_at` (UTC instants).

### 6.4 Profile ID mismatches

None — but the new calls must pass `elderly_profile_id` as a **query parameter** from `selectedProfileId` (same Stage 2 rule).

### 6.5 Loading, error and empty states (all currently missing)

The page has zero async states today (static data). Needed:

- Setup gates: loading / setup-error+retry / no-profile / no-selection (mirror RoutinePage ladder).
- Report **list**: loading / error+retry / empty ("no activity in the last 30 days").
- Report **detail**: loading / error+retry / empty rows ("no tasks were scheduled on this date").
- Finalization: busy guard (double-submit ref), error banner on failure (409 → `api.errConflict`), success toast **only after** the 201 (Stage 2 server-confirmed rule).
- Honest **provisional vs finalized** labeling: `finalized: false` must be visibly "not yet frozen — changes if tasks change"; `finalized: true` shows "frozen snapshot" + `finalized_at`/`finalized_by`.

### 6.6 Backend changes required

**None.** Every capability the Stage 3 objective needs already exists and is covered by tests (103-test suite includes `test_reports.py` with immutability, authorization, timezone, 409/422, payload-structure, amendment and list-frozen-summary tests). No endpoint, schema, model or migration work is proposed. (See §7 for optional/follow-up items requiring approval.)

---

## 7. Missing endpoints or backend changes, if any

**Required for Stage 3: none.**

Optional items that exist in the backend but are deliberately out of scope unless approved:

1. **Amendment creation** (`POST /reports/{day}/amendments`) — exists; UI could record corrections. Listed as a scope decision (Q4), not a backend gap.
2. **Report sharing** — no backend endpoint exists (sending to family would be new backend work). The current "Share" button is simulated. Decision needed (Q6): keep it clearly simulated, remove it, or propose backend work for a later stage.

Known backend behaviors the UI must adapt to (not gaps to fix — informational):

- The list omits days with zero completions and no snapshot (a fully missed, unfinalized day is invisible in history).
- Non-finalized list entries report the **current** active-task count as `total` (approximation).
- `GET /reports/{day}` never 404s — "no report" means a provisional payload (possibly `rows: []`).
- `GET /reports/{day}` accepts future dates (UI will cap its input instead).

---

## 8. Exact files expected to change

| # | File | Change |
|---|---|---|
| 1 | `src/api/types.ts` | Add wire types (`WireReport`, `WireReportRow`, `WireReportSummary`, `WireReportAmendment`) + domain types (`Report`, `ReportRow`, `ReportSummary`, `ReportAmendment`, `ReportStatus`) |
| 2 | `src/api/mappers.ts` | Add `toReport`, `toReportSummary`, `toAmendment` (reuse/extend `toUtcInstant` for naive-UTC timestamps; never fabricate `verified`) |
| 3 | `src/api/routines.ts` | Add `fetchReportSummaries(profileId, range?)`, `fetchReport(profileId, day)`, `finalizeReport(profileId, day?)`, optionally `recordAmendment(profileId, day, reason)` |
| 4 | `src/api/mappers.test.ts` | Unit tests: report wire→domain, UTC normalization of 4 timestamp fields, summary passthrough, status narrowing, amendments mapping |
| 5 | `src/features/routine/RoutineReportPage.tsx` | Full rewrite: setup gates, list+detail fetch states, elder-local default date, history/date selection, honest provisional/finalized labels, server summary tiles, completed/missed rows with `reported_at`/`reported_by`, finalization UI (if approved), removal of demo pill/banner (only after verification) |
| 6 | `src/i18n/format.ts` | Add a small `localDateInTimeZone(tz)` helper (elder-local `YYYY-MM-DD` via `Intl`) as fallback default date |
| 7 | `src/i18n/translations.ts` | New/updated keys ×3 languages (en/hi/bn): provisional/finalized labels, finalize button + confirm/toast/error, history list, date picker label, empty states, load-error title (reuse `rt.loadErrorTitle` where possible), `reported_by` wording, de-sample `rt.reportDesc`/`rt.reportGenerated` |
| 8 | `src/components/layout/AppShell.tsx` | Add `/routine/report` to `isLiveScreen` (footer demo note suppressed) — **only after** live verification |
| 9 | `src/data/demoRoutine.ts` | **Delete after verification** (per instruction: sample stays until real integration is verified) |
| 10 | `src/data/types.ts` | Retire `DailyTask` / `titleByLang` if nothing else uses them after #9 (verify by grep at implementation time) |
| 11 | `src/config/app.ts` | Remove `DEMO_TODAY_ISO` if it becomes unused after #9; **keep `DEMO_TODAY`** (dashboard header, Stage 1 D8 deferral) |
| 12 | `PHASE3_STAGE3_IMPLEMENTATION_REPORT.md` | Final implementation report (created during implementation) |

**Explicitly unchanged:** backend (`backend/**`, 0 files), `App.tsx` routes, `RoutineTabs.tsx`, `RoutineDataContext.tsx` (read `checklist.date` only), `SetupDataContext.tsx`, `AppState.tsx`, dashboard, appointments, companion/AI, no new dependencies.

---

## 9. Proposed implementation sequence

**Step 1 — Report API types + mappers + unit tests.**
Files: `src/api/types.ts`, `src/api/mappers.ts`, `src/api/mappers.test.ts`.
Wire types mirroring §2.2/§2.1 exactly; domain types; `toReport` (naive UTC → `Z` on `generated_at`, `finalized_at`, `rows[].reported_at`, `amendments[].created_at`; `status` narrowing; summary typed), `toReportSummary`, `toAmendment`. Tests for every mapper including "verified is never invented".

**Step 2 — Report API services.**
File: `src/api/routines.ts`.
`fetchReportSummaries(profileId, {start?, end?})` → `GET /routines/reports` (omit range → backend default 30 days); `fetchReport(profileId, day)` → `GET /routines/reports/{day}`; `finalizeReport(profileId, day?)` → `POST /routines/reports/finalize` (omit `day` → elder-local today). Doc-comment contracts like Stage 2. (Optional: `recordAmendment` per Q4.)

**Step 3 — Elder-local default date helper.**
File: `src/i18n/format.ts`.
`localDateInTimeZone(tz: string): string` using `Intl.DateTimeFormat('en-CA', { timeZone: tz })`. Priority for the default selected date: `checklist.date` from `RoutineDataContext` (backend-resolved) → helper with `profile.timezone` → disabled fetch if neither available.

**Step 4 — Report page rewrite: gates + data states.**
File: `src/features/routine/RoutineReportPage.tsx`.
Adopt the RoutinePage gate ladder (setup loading/error/retry → no-profile → no-selection → report loading/error/retry → ready/empty). State kept **page-local** and tagged with `selectedProfileId` (Stage 2 D12 pattern: stale responses for a previous profile are discarded; no effect-based resets). Two fetches: summaries (list) + detail for the selected date.

**Step 5 — History list and date selection.**
File: `src/features/routine/RoutineReportPage.tsx` (+ translations).
Date input (`type="date"`, `max` = elder-local today, `value` = selected date) + quick-pick list of `ReportSummary` entries (newest first, "X of Y complete" + finalized marker). Selecting a day fetches its report. Handle the list's known omission rule with an explicit empty state.

**Step 6 — Completed and missed task display.**
File: `src/features/routine/RoutineReportPage.tsx`.
Render `rows` in backend order (minutes, id): completed rows (`status != "not_reported"`) show time, title, optional notes, "Reported complete at {time} (self-reported)" + `reported_by` name, success badge; missed rows show the warning status/badge. Status text driven strictly by `status` (a literal `verified` would get a distinct honest label — never shown otherwise). Keep `rt.reportFootnote` + `rt.selfReportNote`.

**Step 7 — Summary calculations.**
File: `src/features/routine/RoutineReportPage.tsx`.
Use the **server** `summary` (total/completed/missing tiles as today; optionally show `self_reported` breakdown). No client-side recount — frozen and provisional reports both arrive with authoritative counts.

**Step 8 — Finalization UI (pending Q1–Q3 approval).**
File: `src/features/routine/RoutineReportPage.tsx` (+ translations).
"Finalize this report" button for the selected date when `!finalized` and date ≤ elder-local today; `savingRef` double-submit guard; on **201** patch local state from the response + success toast (server-confirmed); on **409** show `describeApiError` (`api.errConflict`) + refresh (someone else finalized); on **422** (future date) prevented upstream by input cap. Amendments: display `amendments` list always; creation form only if Q4 approved.

**Step 9 — Footer flip + demo removal (after Step 10 verification).**
Files: `src/components/layout/AppShell.tsx` (add `/routine/report` to `isLiveScreen`), delete `src/data/demoRoutine.ts`, clean `src/data/types.ts` / `src/config/app.ts` per §8 #10–11, update `rt.reportDesc`/`rt.reportGenerated` copy. Per instruction, the sample report is removed **only after** the real integration is implemented and verified.

**Step 10 — Testing** (see §10), then `PHASE3_STAGE3_IMPLEMENTATION_REPORT.md`.

---

## 10. Testing strategy

### 10.1 Automated

| Layer | What |
|---|---|
| Unit (`mappers.test.ts`) | `toReport`/`toReportSummary`/`toAmendment`: naive-UTC → `Z` on all 4 timestamp fields; summary passthrough (5 keys, no recompute); status narrowing (`verified` only when present); provisional vs finalized null-field mapping; amendments ordering/content |
| Frontend gates | `npm run typecheck`, `npm run lint`, `npm test` (46 + new), `npm run build` — all green on the final tree |
| Backend suite | `.\.venv\Scripts\python.exe -m pytest -q` from `backend/` — baseline **103 passed** (no backend changes) |
| Live API smoke | New `stage3_smoke.py` (Stage 1/2 pattern, throwaway accounts only): list defaults (30-day elder-local range, newest first, frozen summaries for finalized dates); GET provisional (never 404, empty rows for pre-task dates, future-date behavior); finalize 201 (hash/schema/tz/finalizer present); **second finalize 409**; **future finalize 422**; amendment 201 on finalized / 409 unfinalized / 422 bad reason; **immutability** (finalize → edit+delete task → GET unchanged, `content_hash` stable); authz matrix (401 no token, 403 unlinked elder+caregiver, 404 unknown profile); `summary.verified == 0` always |

**Finalization is irreversible (409 on repeat) — all finalize/amendment tests run exclusively on freshly created throwaway accounts, never on profiles 14/15 or any real test account.**

### 10.2 Manual browser scenarios (planned, ~12)

1. **Real report load** — caregiver selects profile 14/15 → report shows backend rows/summary for elder-local today (date from API, not browser/demo).
2. **History + date selection** — summaries list renders (newest first, finalized marker); picking a historical date (created via a backdated completion on a throwaway account) fetches that day's report.
3. **Provisional labeling** — unfinalized report visibly labeled "not yet finalized / changes if tasks change"; footnote present; no claim of immutability.
4. **Finalize** (throwaway profile) — button → busy guard → 201 → "frozen" badge + `finalized_by`/`finalized_at` + toast after success.
5. **Immutability in UI** — after finalizing, edit/delete a task on that date → reopening the report shows unchanged rows/counts.
6. **Double finalize** — second attempt → honest 409 message (`api.errConflict`), no crash, state refreshed.
7. **Completed vs missed** — mixed day: server counts in tiles, per-row badges/status lines/`reported_by` correct; `verified` never shown (backend never produces it).
8. **Empty states** — no activity in 30 days (list empty but today's report still viewable); date with no tasks (`rows: []` message); no-profile and no-selection gates.
9. **Backend down + retry** — kill uvicorn → SPA-navigate → error banner + `common.retry` → restart → retry → loads (Stage 2 technique; full reload would hit `/auth/me` first).
10. **Go-live polish** — after verification: footer demo note hidden on `/routine/report`, pill/banner removed, hi/bn spot-check of all new keys (Bengali date numerals), English-only paths exercised for 409/422 copy.
11. **Regression** — `/routine` checklist, `/routine/tasks` CRUD, dashboard badge/bottom card, report demo intact **until** the swap, login/profiles/appointments-setup (Stage 0–2 scenarios).
12. **Roles** — elderly sees their own report; caregiver sees each linked profile's report; unlinked profile impossible to reach via UI (Stage 1 selection rules).

### 10.3 Not to be tested / out of scope

Report export/share backend, amendments creation (unless Q4 approved), any scheduler, appointments/companion integration, backend modifications.

---

## 11. Product decisions requiring approval

**Findings first (verified, no assumption):**

- Report finalization is currently **manual** — an explicit authenticated `POST /routines/reports/finalize`. There is **no automatic scheduler** of any kind (grep-verified; documented in `services/reports.py` and the route docstring). Nothing auto-finalizes at midnight or at any other time.
- A **caregiver can finalize** a report for a linked profile (tested → 201).
- An **elderly user can finalize their own** report (tested → 201). There is no role gate.
- If a report is **never finalized**, it stays provisional forever: every read regenerates it from current records, so later task edits, renames, deactivations and deletions **do** change what is shown, and backdated completions **do** appear. It is never frozen.
- An **unfinalized report can be viewed** — `GET` returns it with `finalized: false`, null finalization metadata and no amendments. It must **not** be presented as an immutable historical snapshot; the UI needs a clear provisional-vs-frozen distinction.
- Repeat finalization → **409** (never a silent overwrite); corrections are append-only amendments; finalized reports cannot be edited or deleted through the API at all.

**Questions requiring approval:**

| # | Question | Options / recommendation |
|---|---|---|
| **Q1** | Should the report page expose a **"Finalize report"** button at all? (Backend supports it; nothing triggers it automatically.) | **Recommend: yes** — manual finalization is the backend's designed flow; without it every report stays provisional forever. Alternative: view-only in Stage 3 (then history can never become immutable) |
| **Q2** | Which dates may be finalized from the UI? Backend allows any date ≤ elder-local today. | **Recommend: any selected date ≤ today** (freezing past days is the point of history). Alternative: today only (prevents accidental freezing of history) |
| **Q3** | Which roles see the finalize button? Backend allows both. | **Recommend: both roles** (matches backend + the caregiver-focused objective). Alternative: caregivers only (would add a frontend-only role gate the backend doesn't have) |
| **Q4** | Include **amendments** (corrections) in Stage 3? | **Recommend: display-only** (render `amendments` on finalized reports). Creation form is optional extra scope |
| **Q5** | Default selected date? | **Recommend: elder-local today** (from `checklist.date`, fallback computed from `profile.timezone`) |
| **Q6** | Keep the simulated **"Share report with family"** button? No backend share endpoint exists. | Options: keep (clearly simulated, as today) / remove it / propose a backend share feature for a later stage. **Recommend: keep as-is for Stage 3** (no scope creep) |
| **Q7** | After live verification, **remove the sample report** and its data (`demoRoutine.ts`, pill/banner, footer flip, `DailyTask`/`titleByLang`, `DEMO_TODAY_ISO`)? | **Recommend: yes** — instruction requires keeping the sample only until the real integration is verified; then retire demo-only code (keep `DEMO_TODAY` for the dashboard, D8) |
| **Q8** | Show task **notes** in report rows? Snapshot preserves them. | **Recommend: yes**, as secondary text when non-empty (better family context) |
| **Q9** | Completed/missed presentation? | **Recommend: single ordered list + per-row badges + summary tiles** (current design, minimal redesign). Alternative: two grouped sections ("Completed" / "Missed") |
| **Q10** | Cap the date picker at elder-local today? (Backend GET would allow future dates and show all current tasks as missed.) | **Recommend: yes**, cap at today — avoids a confusing pseudo-report |

**Informational (no approval needed, but set expectations):** the history list only contains days with completion activity or a finalized snapshot — a fully missed, unfinalized day will not appear in the list (backend behavior, would require backend changes to alter — not proposed); non-finalized list `total` reflects the current task count.

---

*Read-only inspection complete. No implementation started; no backend, database, or existing feature files touched. Waiting for review and approval of Q1–Q10 before Stage 3 implementation.*
