# Phase 3 — Stage 3 Implementation Report: Daily Report Integration

**Date:** 2026-12-20
**Status:** Complete — ready for review. No commits made (Stage 3 left uncommitted per instructions). Stage 4 not started.

---

## 1. Scope delivered

The hardcoded Family Report demo was replaced with a real, backend-driven report experience while the original demo was kept as a clearly labelled, non-finalizable **Sample Report** below the real section.

Decisions applied (from `PHASE3_STAGE3_INSPECTION.md`, Q1–Q10):

| # | Decision |
|---|----------|
| Q1 | Finalize is exposed to **both** roles — elderly person and authorized caregiver; no role gate in the UI. |
| Q2 | Default report date = the elderly person's **local today** (`profile.timezone`). |
| Q3 | Share Report kept, labelled **Simulated** (toast only, no email/notifications). |
| Q4 | The sample report is **kept**, separated and labelled. |
| Q5 | Task notes are displayed on each row. |
| Q6 | Completed + missed tasks render as **one ordered list** (server order) with clear status indicators. |
| Q7 | Date input is capped at today (`max` attribute + `isFutureDate` guard); no future dates. |
| Q8 | Amendments are **displayed read-only** when the backend returns them; no new amendment workflow. |
| Q9 | Finalization requires a confirmation dialog identifying the date and the immutable, cannot-be-undone nature of the action. |
| Q10 | Both empty states exist: a global one (no reports at all) and a per-date one (no tasks for the chosen date). |

No backend contract or schema changes were made. No blockers were found; nothing stopped for contract review.

---

## 2. Files changed

**Modified (9):**

| File | Change |
|------|--------|
| `src/api/types.ts` | Wire + domain report types: `WireReport`, `WireReportRow`, `WireReportSummaryEntry`, `Report`, `ReportRow`, `ReportSummaryEntry`, `ReportAmendment`, status unions. |
| `src/api/mappers.ts` | `toReport`, `toReportRow`, `toReportSummaryEntry`, `toReportStatus`; `toUtcInstant` normalizes the 4 naive-UTC instants (`generated_at`, `finalized_at`, `reported_at`, amendment `created_at`) by appending `Z`. |
| `src/api/routines.ts` | `fetchReportSummaries(profileId)`, `fetchReport(profileId, day)`, `finalizeReport(profileId, day)`. |
| `src/i18n/format.ts` | `localDateInTimeZone(tz, now?)` (elder-local calendar day) and `isFutureDate(day, today)` (blocks dates after today). |
| `src/i18n/translations.ts` | ~32 new/updated keys × 3 languages (en/hi/bn): date picker, empty/error states, statuses, summary tiles, finalize dialog/toast/error, amendments, sample labels, share, footnote. Key type parity is compile-enforced. |
| `src/data/demoRoutine.ts` | `demoReportPerson` — fictional sample person (Ashwini Sharma, age 78) living only in demo data; value import of `../config/app.ts` switched to explicit `.ts` extension for the pure Node test runner. |
| `src/features/routine/RoutineReportPage.tsx` | Full rewrite: gates, date picker, history, report states, finalize modal, sample section (see §3–§6). |
| `src/components/layout/AppShell.tsx` | `/routine/report` added to `isLiveScreen` (the demo footer note is hidden on the live report page). |
| `src/api/mappers.test.ts` | +5 report mapper tests (full snapshot, provisional honesty, empty day, summary entries, status narrowing). |

**New (3 tests + 1 inspection doc):**

- `src/i18n/format.test.ts` — `localDateInTimeZone` (timezone resolution, unknown-tz fallback) and `isFutureDate` (blocks future, allows today/past).
- `src/data/demoRoutine.test.ts` — sample separation: sample data is fictional, self-contained, and never mixed into backend report mapping.
- `src/i18n/translations.test.ts` — every Stage 3 report key exists and is non-empty in all three languages; placeholder sets are identical across languages.
- `PHASE3_STAGE3_INSPECTION.md` — read-only backend contract inspection (source of truth for this stage).

Diff: **9 files, +1,255 / −108 lines** (plus the new files above).

---

## 3. Endpoints used (backend contract, unchanged)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/v1/routines/reports?elderly_profile_id={id}` | GET | Report history: elder-local last 30 days, newest first, days with completions and/or finalized snapshots. Entries: `{date, completed, total, finalized}`. |
| `/api/v1/routines/reports/{day}?elderly_profile_id={id}` | GET | One date: frozen payload when finalized, otherwise a provisional report. Never 404s (future dates allowed by backend → UI caps at today). Malformed `day` → 422. |
| `/api/v1/routines/reports/finalize?elderly_profile_id={id}&day={day}` | POST | Finalize → 201 + snapshot; 409 if already finalized; 422 for future/invalid day; 401/403/404 for auth/authorization/profile errors. Explicit `day` query param (no body ambiguity). |

Response shapes are consumed exactly as returned — no invented fields. Notable backend behaviors relied on:

- `summary.verified` is **always 0** in this phase; statuses are `self_reported` / `not_reported` (never `verified`). Unknown status strings map to `self_reported` — the UI never claims verification.
- Report rows are server-ordered (minutes, id) and cover tasks that existed on that local date plus tasks with backdated completions on that date (documented, intentional backend rule).
- Finalized reports serve the frozen snapshot payload (rows/counts immutable even if tasks are later deleted); `amendments[]` is attached for finalized dates.
- Instants are naive UTC strings → appended `Z` before rendering.

---

## 4. Retrieval and display

**Selection model**

- Selected date is tagged `{profileId, day}`; a stale selection from a previous profile is ignored on profile switch.
- Default date = `checklist?.date ?? localDateInTimeZone(profile.timezone)` — the elderly person's local today.
- Date input: `<input type="date" max={today}>`; `isFutureDate` re-checks before fetching. Any past date up to today is selectable.
- History entries act as shortcuts: clicking a day sets the date input and loads that report.

**Fetch states** (separate, each tagged by profile/key so stale responses are discarded):

- **Summaries** (`summariesKey`) → history list; **detail** (`detailKey`) → selected-date report. A detail error wins over the ready state (error banner + retry shown instead of stale data).
- Loading: inline loading state (verified repeatedly in the browser).
- Error: banner “Couldn’t load the report” + backend/network detail + **Try again** button (bumps `detailKey`).

**Report card (server data only — the frontend never computes a replacement report)**

- Heading `Report for {date}` (locale-formatted), `Generated {time}`, status badge **Provisional** / **Finalized snapshot**.
- Summary tiles straight from `summary`: Reported complete / Not reported / Tasks in the list (verified to match server counts, e.g. 1 / 1 / 2).
- One ordered list of rows: scheduled time, title, task note (when present), status text with reporter (`Reported complete at {time} by {name} (self-reported)` / `(self-reported)` variant / `Not reported — a gentle reminder may help`), and a visual status badge.
- Provisional banner: report can still change; finalize to freeze.
- Finalized banner meta: `Frozen {time} by {name}`.
- Amendments rendered read-only (`Corrections on this report`, `Recorded by {name} on {date}`) when the backend returns them — no creation workflow added.
- Footnote explains that “Reported complete” means self-reported, not independently verified.
- Finalize button visible only for **provisional** reports, for **both roles**.

---

## 5. Sample report separation

The original demo survives as a section **below** the real report:

- Section pill **SAMPLE REPORT** + heading **“Sample report — fictional example”** + description: *“Illustrative data for a fictional person (age 78). It is not a real report and cannot be finalized.”*
- Fictional person (`demoReportPerson`: Ashwini Sharma, age 78) lives only in `src/data/demoRoutine.ts`; sample tiles/rows come from static demo data, never from API mappers.
- **No finalize button** in the sample section (not finalizable, not modifiable).
- Share button kept with a **Simulated** badge; clicking shows the toast *“Simulated — no report was actually sent.”*
- Separation is test-enforced: `demoRoutine.test.ts` asserts sample data is fictional, self-contained, and never mixed into backend report mapping.
- `/routine/report` is in `isLiveScreen`, so the global “Demo build — every action is simulated” footer note is hidden on this page (the sample has its own banner instead).

---

## 6. Empty states

- **Global** (no rows **and** no history): “No reports yet” + explanation that reports appear as daily tasks are recorded and finalized + full sample section below.
- **Per-date** (no rows for the selected date, but history exists): “No tasks were scheduled for this date.” — history list stays visible. Verified live after deleting all tasks (finalized snapshots kept the history; provisional dates showed the per-date empty state).
- History empty variant: “No previous reports yet.”

---

## 7. Finalization flow

1. **Finalize report** (provisional only) → confirmation modal:
   - Title: “Finalize this report?”
   - Body names the **selected date** and states the report becomes an **immutable historical snapshot** that **cannot be undone** through this app.
   - Footer: Cancel / Yes, finalize (manually translated via `common.cancel`).
2. **Cancel** → dialog closes, nothing changes (verified: still Provisional, button intact).
3. **Confirm** → `POST /reports/finalize?…&day={day}` → on success: detail patched from the backend response, detail + summaries keys bumped (re-fetch from backend), success toast *“Report finalized — the snapshot is now frozen.”*, badge switches to **Finalized snapshot**, Finalize button disappears, history entry gains the finalized badge.
4. **Never claims finalized before backend confirmation**: the state only flips after the 201 response (or after the post-conflict refresh).
5. **409 conflict** (already finalized elsewhere): in-dialog error banner “Couldn’t finalize the report” + “That change conflicts with the current information.” + the dialog is refreshed to the frozen state on close — never overwrites an already-finalized report, never simulates success.
6. **422** (future/invalid day) and auth failures (401/403/404) surface through the shared error mapping (covered by smoke tests).
7. **Reload persistence** verified: finalized state comes from the backend on every load.

---

## 8. Test results (actually executed at delivery)

### Automated

| Gate | Command | Result |
|------|---------|--------|
| Lint | `npm run lint` (oxlint) | ✅ clean — 0 issues |
| Types | `npm run typecheck` (`tsc -b`) | ✅ clean |
| Frontend tests | `npm test` (`node --test`) | ✅ **59/59 pass**, 0 fail (includes 5 report-mapper tests, 4 date-helper tests, 2 sample-separation tests, 2 translation-parity tests, plus all prior stages) |
| Build | `npm run build` | ✅ built in 1.17 s — `dist/assets/*.js` 496.96 kB (gzip 137.47 kB), CSS 23.56 kB |
| Backend tests | `pytest` (baseline) | ✅ **103 passed** — no backend files changed in Stage 3, so this baseline stands |
| Live contract smoke | `stage3_smoke.py` (temp dir, throwaway accounts) | ✅ **34/34 passed** |

Smoke coverage highlights: 401 without token, 403 cross-user, 404 unknown profile; empty history `[]`; empty provisional report shape; provisional report with counts, `verified == 0`, self-reported rows, notes, naive-UTC instants; future GET → 200 (UI caps client-side); malformed day → 422; future finalize → 422; caregiver finalize → 201; repeat finalize → 409; snapshot immutability after task mutation; amendment display contract; read-only checks on shared profile 14.

### Manual browser verification (live, throwaway account `s3-ui-7eneipkn@example.com`, profile “Browser Report Elder”)

| # | Scenario | Result |
|---|----------|--------|
| 1 | Loading state on route entry | ✅ observed |
| 2 | Global empty state (empty linked-caregiver view of profiles 14/15) | ✅ “No reports yet” + empty history + full sample section |
| 3 | Provisional report for today: server tiles 1/1/2, row statuses with reporter names, task note displayed, provisional banner, Generated time | ✅ |
| 4 | Date input `max` = today (2026-12-20), default value = today | ✅ via DOM |
| 5 | History click → historical selection (Dec 19 card + counts + date input swap) | ✅ (backend legitimately returned 1 row for the backdated day) |
| 6 | Finalize dialog content (date + immutable/cannot-undo text + buttons) | ✅ |
| 7 | Cancel → no changes (still Provisional, button back, 2 history entries) | ✅ |
| 8 | Confirm → success toast *“Report finalized — the snapshot is now frozen.”* + **Finalized snapshot** badge + button gone + “Frozen … by …” meta + history badge | ✅ (toast captured with tight polling; 4.5 s lifetime) |
| 9 | Reload persistence of finalized state | ✅ |
| 10 | 409 conflict path: finalize via API while dialog open → confirm → in-dialog conflict banner → close → auto-refresh shows frozen state | ✅ |
| 11 | Per-date empty state (all tasks deleted → Dec 15/16): “No tasks were scheduled for this date.” with 4-entry history intact | ✅ |
| 12 | Snapshot immutability in UI: frozen rows still served after task deletion | ✅ |
| 13 | Sample Share → toast *“Simulated — no report was actually sent.”* | ✅ |
| 14 | Sample section (pill, heading, fictional person, age 78, demo banner, tiles, rows, footnote) | ✅ |
| 15 | Hindi: section/date/history/sample/empty keys + finalize dialog (title, body with localized date, रद्द करें / हाँ, फ़ाइनलाइज़ करें) | ✅ no raw keys, no placeholder leaks |
| 16 | Bengali: same set + finalize dialog (Bengali numerals in date: বুধবার, ১৬ ডিসেম্বর, ২০২৬) | ✅ |
| 17 | Error + retry: backend stopped → date change → “Couldn’t load the report” + “Cannot reach the server…” + Try again; backend restarted → Try again recovers (date preserved, empty state + history) | ✅ |
| 18 | Footer demo note hidden on the report page (`isLiveScreen`) | ✅ |
| 19 | Role access: elderly (full session) + caregiver (empty-state session) + API authz (smoke) | ✅ |

---

## 9. Known limitations

1. **Viewer-local time rendering** — report instants (generated/frozen/reported) are displayed in the **browser's** timezone; the backend returns naive UTC and no per-report timezone conversion is performed in the UI.
2. **`verified` never occurs** — backend produces only `self_reported`/`not_reported` in this phase (`summary.verified` always 0). The UI shows the honest “self-reported” wording plus the footnote; the `Independently verified…` string exists for a future backend capability but is never triggered today.
3. **Row selection is backend-defined** — a task created after a date appears in that date's report only via a backdated completion (intentional backend rule, documented in `generate_report`); the UI renders whatever the server returns.
4. **Future dates** — backend `GET /reports/{day}` returns 200 for future days; the UI enforces `max={today}` + `isFutureDate` client-side (per spec; no backend change requested).
5. **Share is simulated** — toast only, labelled Simulated; no email/notification integration (explicitly out of scope).
6. **Amendments are display-only** — no creation workflow added (spec: display if supported, no new workflow).
7. **Stage 1 items still open** (unchanged): dashboard `DEMO_TODAY` demo date/banner (`config/app.ts`, decision D8); age not clearable via PUT (decision D6).
8. **`demoRoutine.ts` uses an explicit `.ts` import extension** for `config/app.ts` so the pure Node test runner resolves it (`allowImportingTsExtensions` is enabled in both tsconfigs).
9. **Browser quirk (tooling, not product)**: the a11y-ref click helper occasionally races a React re-render (`UnknownVizError` / wrong target); verification used DOM text-based clicks — no product impact.

---

## 10. Manual verification steps (reproducible)

Prereqs: backend on `127.0.0.1:8001`, Vite on `localhost:5173`, an elderly account with at least one recurring task and one recorded completion (throwaway accounts only — **never finalize shared profiles 14/15**).

1. **Empty state** — open `/routine/report` with an account that has no completions/snapshots → “No reports yet”, empty history, sample section below.
2. **Provisional report** — record a completion on the checklist → open `/routine/report` → date defaults to today (local tz), `max` = today, badge **Provisional**, tiles match server counts, row shows status text + note, history gains today's entry.
3. **Date picking** — choose a past date from the picker or click a history entry → card reloads for that date; a date without tasks shows the per-date empty state while history stays.
4. **Finalize (cancel path)** — click **Finalize report** → dialog names the date and says immutable/cannot be undone → **Cancel** → nothing changed.
5. **Finalize (success path)** — reopen → **Yes, finalize** → success toast, badge **Finalized snapshot**, button gone, `Frozen {time} by {name}`, history badge, reload still finalized.
6. **Conflict path** — with the dialog open, finalize the same day via API (`POST /api/v1/routines/reports/finalize?elderly_profile_id=…&day=…`), then click **Yes, finalize** → in-dialog conflict error; close → frozen state shown.
7. **Error/retry** — stop the backend, change the date → error banner + network detail → restart backend → **Try again** → report recovers with the chosen date.
8. **Languages** — switch हिन्दी / বাংলা → section, date picker, statuses, history, empty states, sample labels and the finalize dialog are all translated (no raw `rt.*` keys, no `{placeholders}` leaking).
9. **Sample separation** — sample section shows SAMPLE REPORT pill, fictional person (age 78), demo banner, Simulated share badge; it has no finalize control anywhere.

---

## 11. Stop point

Stage 3 is complete and verified. Per plan, work **stops here for review** — no Stage 4 work (appointments/AI companion), no notifications/scheduling/auto-finalization, no removal of the sample report, no redesign of unrelated pages, no changes to the three core features. Git: Stage 3 changes are uncommitted on `main` awaiting review instructions.
