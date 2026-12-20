# Phase 3 — Stage 2 Implementation Report: Daily Routine & Task Integration

**Status:** Implemented and verified. **Not committed, not pushed** (per instructions — changes remain in the working tree for review).
**Date:** 2026-12-20 · **Preceded by:** `PHASE3_STAGE2_INSPECTION.md` (approved plan) · Stage 0 (`a02513c`, `2d8f6b5`) and Stage 1 (`9d931fa`, pushed) unchanged.

---

## 1. Summary

The daily-routine feature now runs entirely against the verified backend endpoints. The checklist, task manager, and dashboard read and write real API data for the **explicitly selected profile**; the family report tab remains a clearly labelled sample fed by a dedicated demo-only module; all routine mock state and seeds were retired from shared `AppState`.

| Area | Before (mock) | After (Stage 2) |
|---|---|---|
| Checklist (`/routine`) | Local mock tasks + `localStorage`-free flips, fixed demo date, "Start the day again" | API checklist, server-confirmed complete/undo, backend `date`, no reset button |
| Task manager (`/routine/tasks`) | Local CRUD, "(demo only)" toasts, delete with no warning | API CRUD, server-confirmed toasts, 422 field errors, delete-history warning |
| Dashboard | Mock "3 of 7" badge + mock attention count | Real API badge/attention with loading / unavailable states |
| Report (`/routine/report`) | Shared `AppState` mock tasks | Own demo-only module (`demoRoutine.ts`), pill + banner + footer note intact |
| Shared state | `AppState` held tasks/completions/`DEMO_TODAY_ISO` seeds | `AppState` = appointment cycle only |

---

## 2. Decisions implemented (Q1–Q8)

| # | Decision | Implementation |
|---|---|---|
| Q1 | Dashboard routine progress + attention from real API | `DashboardPage` reads `useRoutineData()`; badge shows real counts, shows `common.loading` while loading, **hides** on error/no-profile/no-selection; attention "tasks" entry only when ready && missing > 0; bottom card shows real counts + real API date, `Loading…`, or `rt.progressUnavailable` |
| Q2 | Report tab stays sample/demo | `RoutineReportPage` now imports `demoRoutineTasks` / `demoRoutineCompletions` from `src/data/demoRoutine.ts`; no report APIs; MOCK DATA pill, demo banner and footer note remain on this tab |
| Q3 | Remove "Start the day again" | Button + `rt.resetDay` key removed from all three languages; no bulk completion deletion exists |
| Q4 | Retire routine mocks from shared `AppState` | `AppState.tsx` reduced to cycle state; `mockTasks`/`mockCompletions` deleted from `mockData.ts`; demo data lives only in `demoRoutine.ts` |
| Q5 | Display backend-returned elder-local date | Checklist header uses `checklist.date` verbatim via `formatChecklistDate()` (parsed as a calendar date at local midnight — no timezone math); no `day` param is ever sent; dashboard bottom card uses the same date |
| Q6 | Delete-confirm warns about completion history | `rt.deleteConfirm` updated in en/hi/bn: *"…Its saved completion history will also be deleted."* |
| Q7 | `RoutineDataProvider` inside `SetupDataProvider` | Mounted in `App.tsx` between `SetupDataProvider` and `AppStateProvider` |
| Q8 | Server-confirmed (non-optimistic) completion | All five mutations await the API and patch local state **only from the server's response**; failures throw to the page, which shows an honest error banner; no success toast before server confirmation |

Carried Stage 1 patterns: dedicated context with profile-tagged state (D12), explicit idle/loading/error/ready, per-block errors/toasts, `isLiveScreen` footer suppression extended to `/routine` and `/routine/tasks` (**not** `/routine/report`).

---

## 3. What was built

### New files (4)

| File | Purpose |
|---|---|
| `src/api/routines.ts` | `fetchChecklist`, `createTask`, `updateTask`, `deleteTask`, `completeTask`, `undoCompletion` via existing `request<T>()`. `elderly_profile_id` as **query param** on create/checklist; no `day` param; `minutes` always sent with `time_label`; DELETE for removal (never `active: false`) |
| `src/state/RoutineDataContext.tsx` | Checklist state keyed by profile id (stale-response protection), statuses, `reload`/retry, five actions with per-action error propagation (thrown to callers; context never toasts), counts recomputed from server-returned tasks after each patch, local re-sort mirroring backend `ORDER BY minutes, id` |
| `src/data/demoRoutine.ts` | Demo-only sample tasks/completions for the report tab (moved out of `mockData.ts`) |
| `src/i18n/format.ts` | `formatChecklistDate()` — shared elder-local date formatting (Q5) |

### Modified files (12)

- `src/api/types.ts` — wire types (`WireTask`, `WireChecklist`, `WireCompletion`, `WireCompletionAction`, `WireTaskCreateRequest`, `WireTaskUpdateRequest`) + domain types (`Checklist`, `ChecklistTask`, `TaskCompletionDetail`, `TaskCreateInput`, `TaskUpdateInput`, `CompletionActionResult`)
- `src/api/mappers.ts` — task/completion/checklist/action mappers, `toUtcInstant` (naive UTC → `Z`), `toTaskCreateBody` (`active: true` always), `toTaskUpdateBody` (never sends `active`, always sends `minutes`), `sortChecklistTasks`
- `src/api/mappers.test.ts` — 7 new unit tests (39 → 46)
- `src/App.tsx` — `RoutineDataProvider` mounted inside `SetupDataProvider`
- `src/features/routine/RoutinePage.tsx` — full rewrite: gates (setup loading/error → no-profile → no-selection → routine loading/error → ready/empty), backend counts for progress, server-confirmed toggle with per-action tagged error banner, response `date` line, `verification_status`-driven badge, mock pill + reset button removed
- `src/features/routine/TaskManagerPage.tsx` — full rewrite: real CRUD with double-submit ref guards, client validation (empty + >160 title), 422 → field errors (`title`/`time_label`), other failures → modal/banner with `describeApiError`, toasts only after server success, backend ordering as returned, demo labels removed, gates added
- `src/features/dashboard/DashboardPage.tsx` — Q1 real-data badge/attention/bottom card with explicit states
- `src/features/routine/RoutineReportPage.tsx` — reads `demoRoutine.ts` instead of `AppState`
- `src/components/layout/AppShell.tsx` — `isLiveScreen` += `/routine`, `/routine/tasks`
- `src/i18n/translations.ts` — 5 new keys ×3 languages (`rt.checklistDate`, `rt.loadErrorTitle`, `rt.actionErrorTitle`, `rt.errTitleTooLong`, `rt.progressUnavailable`), toast wording de-demoed ×3, `rt.deleteConfirm` history warning ×3, `rt.resetDay` removed ×3
- `src/state/AppState.tsx` — task/completion slice removed (cycle state only)
- `src/data/mockData.ts` — `mockTasks`/`mockCompletions` + related imports removed

**Not touched:** backend (0 files), appointment mocks/`mockCycle`/`mockAppointmentRecords`, Stage 0/1 integrations, companion/AI, reports endpoints, no new dependencies.

---

## 4. Verification performed

### 4.1 Automated gates (final tree)

| Gate | Result |
|---|---|
| `npm run typecheck` | ✅ clean |
| `npm run lint` (oxlint) | ✅ clean |
| `npm test` | ✅ **46/46** (39 baseline + 7 new mapper tests) |
| `npm run build` | ✅ built (476 kB JS / 24 kB CSS) |
| backend `pytest -q` (from `backend/`) | ✅ **103 passed** (baseline intact; no backend changes) |

### 4.2 Live API smoke — `stage2_smoke.py` → **37/37 passed**

Location: `C:\Users\pousa\AppData\Local\Temp\opencode\stage2_smoke.py` (throwaway accounts only; rerun with the backend venv python). Covers, exactly as the frontend calls them:

- GET checklist without `day` → 200, elder-local `date` echoed, counts correct
- POST with query-param profile id → 201, `minutes` preserved, `completed: false`
- 422 field keys: `title` (empty), `time_label` (>40 chars), `minutes` (>1440), `elderly_profile_id` (missing query) — the keys the UI maps
- GET ordering by `(minutes, id)`; PATCH full + partial (title preserved, explicit `minutes` applied)
- Completion lifecycle: 201 `created:true` → 200 `created:false` idempotent; `reported_at` **naive UTC** (no offset — frontend appends `Z`); `verification_status: self_reported`; action `date` == checklist `date`
- Undo: 200 `undone:true` → repeat 200 `undone:false`; counts revert
- Authz: 401 no token, 404 unknown profile/task, 403 unlinked elder (GET/PATCH/DELETE), linked caregiver reads **and** writes (no role gate), double-delete → 404
- Cascade: deleting a task removes it and its completions; `PATCH active:false` hides a task (documented reason the frontend uses DELETE)

### 4.3 Manual browser scenarios — **all 12 performed**

| # | Scenario | Result | Evidence |
|---|---|---|---|
| 1 | Checklist load | ✅ | Greeting, backend counts `0 of 1`, task rendered with time/notes/badge |
| 2 | Complete / undo (server-confirmed) | ✅ | Tap → button/progress change; direct API read showed `completed:true`, `self_reported`, naive UTC; undo → `0 of 1`, API `undone` |
| 3 | Refresh persistence | ✅ | Full reload → still `1 of 1`, badge "Reported at 4:43 PM (by you)" (= 11:13 UTC rendered correctly through the `Z` normalization) |
| 4 | Caregiver profile switching | ✅ | Profile 14 → `0 of 1` + task; switch to 15 → `0 of 0` empty — no stale data (tagged state) |
| 5 | Caregiver CRUD | ✅ | Created "Caregiver-made task" on profile 15 (server: `minutes: 615`), deleted it via dialog; both server-confirmed |
| 6 | Elderly CRUD | ✅ | Create → toast "Task added."; edit time → "Task updated."; delete → "Task removed."; toasts only after server response (observed in-flight `Loading…` with empty toast log first) |
| 7 | Empty state | ✅ | "There are no tasks today…" on both routine and task-manager screens |
| 8 | No-profile / no-selection | ✅ | Fresh elderly account → "No profile yet… Create a profile"; caregiver without selection → "Choose a profile… the app will not pick one for you"; dashboard shows `rt.progressUnavailable`, **no numbers** |
| 9 | Backend down + retry | ✅ | Killed uvicorn → "Couldn't load the daily checklist / Cannot reach the server… / Try again" → restart → retry → `Loading…` → checklist loaded |
| 10 | Timezone / date | ✅ | "Checklist for Sunday, December 20, 2026" from API `date` (never browser clock); reported-at times render in local zone from normalized UTC; hi/bn dates localize (Bengali numerals) |
| 11 | Honest labels / mock-label removal | ✅ | No MOCK DATA pill, no "(demo only)" toasts, no reset button on live screens; footer demo note hidden on `/routine` + `/routine/tasks`, **present** on `/routine/report`; self-report + "not independently verified" notes intact |
| 12 | Stage 0/1 regression | ✅ | Login (elder + caregiver), `/profiles` list/select, `/appointments/setup` (profile + schedule + doctor forms) all render and function; `mockCycle`/appointments untouched |

Additional checks performed: dashboard Q1 live (`0 of 0` → attention entry appears only when missing > 0 → `1 daily tasks are not yet reported…`), footer matrix (report=shown / routine=hidden / tasks=hidden), client-side validation (empty title/time → field errors, no request), Hindi + Bengali spot-check of all new keys on the routine page, no-profile dashboard state.

**Cleanup:** all throwaway tasks deleted (profiles 14 and 15 back to 0 tasks); smoke/noprofile accounts are isolated throwaway accounts. Destructive operations were performed only on throwaway tasks.

---

## 5. Performed vs. not performed / untested

**Performed:** everything in §4, plus all Q1–Q8 decisions and M1–M13 gap closures from the inspection.

**Not performed (out of scope / deferred):**
- Stage 3 work of any kind — **not started**.
- Commit/push — **deliberately not done**; working tree holds all changes (`git status`: 12 modified, 4 new source files, 2 untracked docs).
- Backend changes — none (0 files under `backend/` modified).

**Untested or only partially tested (honest gaps):**
- **Responsive/a11y re-audit:** markup, roles, `aria-pressed`, progressbar and focus behavior were preserved from Stage 1 and spot-checked via accessibility snapshots, but no dedicated axe/lighthouse pass was run this stage.
- **Translation coverage:** all new/changed keys exist and render in en/hi/bn (routine page spot-checked in all three); the 422 field-error path and delete-warning copy were exercised live only in English.
- **Concurrency:** rapid simultaneous taps on different tasks and mid-flight profile switches during a mutation are handled by design (tagged patches discarded for stale profiles) but were not stress-tested.
- **401 mid-session on routine screens:** global token-expiry redirect (Stage 0 handler) applies, but not re-exercised specifically on `/routine` this stage.
- **Report finalize/amendment endpoints:** exist in the backend but are intentionally unused (no report APIs, per scope).

---

## 6. Known limitations (carried or by design)

1. **Dashboard demo chrome remains** — header date "Sunday, 1 November 2026", MOCK DATA pill and demo attention entries (appointment/dental) are Stage 1 deferral **D8** (demo dates not in Stage 2 scope). The routine-specific numbers/date on that screen are now real; only the demo banner context remains.
2. **`time_label` empty is valid server-side** (`default=""`); the UI enforces non-empty as a stricter UX rule, and >40 chars 422s server-side. Server messages for length errors fall back to English via `describeApiError` only for unmapped fields; `title` >160 is caught client-side with a localized message.
3. **`titleByLang`/`DailyTask` retained** solely for the demo report module and `data/types.ts`; live tasks use single-string `title`.
4. **Age cannot be cleared via PUT** — Stage 1 limitation (D6), unchanged and unrelated to Stage 2, confirmed still present.
5. **`minutes` client parsing** mirrors the old FE rules (invalid/`Through the day` → 1440, which the backend accepts as `le=1440`); `minutes` is always sent explicitly so the backend's different invalid-input rule (→ 0) never applies (M6 closed).
6. **Backend restart requirement** for the offline scenario: killing uvicorn also breaks `/auth/me` on full reload (session restore), so the error-state test used an in-app profile switch to trigger a fresh checklist fetch — auth behavior itself is Stage 0/1 and unchanged.

---

## 7. How to re-verify

```powershell
# Frontend gates (repo root)
npm run typecheck ; npm run lint ; npm test ; npm run build

# Backend suite (unchanged baseline)
cd backend ; .\.venv\Scripts\python.exe -m pytest -q     # expect 103 passed

# Live contract smoke (backend must run on :8001)
.\.venv\Scripts\python.exe C:\Users\pousa\AppData\Local\Temp\opencode\stage2_smoke.py   # expect 37/37
```

---

**Stage 2 complete. Stopping here for review — no Stage 3 work, no commit, no push.**
