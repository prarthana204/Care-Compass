# Phase 3 — Stage 1 Implementation Report: Profile and Setup Integration

**Date:** 20 December 2026
**Branch:** `main`
**Status:** ✅ Implemented, verified, and stopped for review. **Stage 2 not started.**

---

## 1. Summary

Stage 1 wires the frontend profile / schedule / doctor / caregiver setup flows to the
verified backend endpoints from `PHASE3_STAGE1_INSPECTION.md`, replacing the mock setup
seed data with real API state while leaving every unrelated mock feature untouched.

- **19 files modified, 6 files added** (~+1 530 / −560 lines).
- New API surface: profile update, schedules (query-param contract), doctor create,
  caregiver link-by-email — with pure client-side doctor dedupe (D1).
- New `SetupDataContext` (D4/Option A): API-backed profiles + schedules with explicit
  `idle / loading / error / ready` states and **explicit, persisted profile selection**
  for multi-profile caregivers (no silent first-row pick).
- `AppointmentSetupPage` rewritten into **four independently saved blocks** — profile,
  schedule, doctor, caregiver link — each with its own loading/error/toast handling;
  a failed block never claims the whole setup saved.
- Dashboard greeting + contact cards, Appointments setup summary, Profiles page, and the
  Routine / Companion / Help name-contact consumers now read from the new source with
  honest fallbacks and loading / error / no-profile / no-selection / empty states.
- Setup mock seeds retired: `mockProfile`, `mockCaregiver`, `mockDoctor`, `mockSchedule`,
  `saveSetup`, `SetupValues`, and their now-dead types.
- 41 new translation keys added to **en / hi / bn** (all three blocks match; enforced by
  `tsc`); 2 stale "demo only" keys (`ap.saveSetup`, `ap.savedToast`) removed everywhere.

**No backend code, endpoints, migrations or DB changes were made (D10).**

---

## 2. Decisions implemented (D1–D10)

| # | Decision | How it shipped |
|---|----------|----------------|
| D1 | Client-side doctor dedupe | Pure `src/api/dedupe.ts` (`isDuplicateDoctor`: trim/collapse/casefold, all stored fields must match). Unit-tested (6 tests). Backend untouched — verified live: duplicate POST is blocked *before* any request. |
| D2 | Caregiver block = linked list + owner-only link form | Read-only linked-caregiver cards (name / relationship / email / phone) + owner-only "Link a caregiver" form. Caregivers never see the link form or the 403 path. |
| D3 | Owner-only timezone field | Editable input for elderly owners, prefilled from the API; read-only text for caregivers; empty/invalid IANA → localized field error. **Never sent for caregiver accounts** (conditional spread in the PUT body). |
| D4 | Option A — dedicated `SetupDataContext` | `src/state/SetupDataContext.tsx`, mounted inside `AuthProvider` in `App.tsx`. Real setup data never enters mock `AppState`; `useAppState()` now only serves cycle/tasks/completions. |
| D5 | Single-schedule UI | No schedule → `POST`; ≥1 → `PUT` the first schedule returned. Live-verified: create→update sequence leaves **exactly one** schedule row (server-side count checked). |
| D6 | Empty age omitted from PUT | `toProfileUpdateBody` skips `age: null`. Unit-tested + live-verified: PUT without age kept `age=70`; UI never converts blank → 0 (blank profile renders `—`, not `0`). |
| D7 | Elderly with no profile → clear message + `/profiles` link | `ap.noProfileTitle/Body/Action` banner on dashboard, appointments summary and setup page. |
| D8 | Defer dashboard demo dates / attention list | Untouched — `DEMO_TODAY`, `DEMO_DENTAL_DATE`, attention list and mock badges still render as before. |
| D9 | Keep `VITE_API_BASE_URL=http://127.0.0.1:8001` | `.env.development` unchanged; all live testing ran against port 8001. |
| D10 | No backend changes | Zero backend files touched; backend test suite unchanged and green (103 passed). |

**Multi-profile requirement (explicit):** selection is stored under
`localStorage["care-selected-profile"]`, re-validated against every freshly fetched list,
and derived per account: elderly → always their own profile; caregiver → only an explicit
choice that is still accessible, otherwise `null` ("nothing selected"). The selected id is
the single source used by the setup context, the setup page, the dashboard and all API
calls (`profile.id`), and schedules are refetched per selection (tagged by profile id so a
slow response can never surface the previous profile's data).

---

## 3. What changed (files)

**Added**
- `src/api/dedupe.ts` + `src/api/dedupe.test.ts` — pure duplicate check (D1).
- `src/api/schedules.ts` — `fetchSchedules` / `createSchedule` / `updateSchedule`
  (`elderly_profile_id` as **query param**, per backend routes).
- `src/state/SetupDataContext.tsx` — API-backed profiles + schedules, explicit selection,
  `reload()` / `selectProfile()`, tagged results (stale-response safe), explicit states.
- `src/components/ui/LoadingRow.tsx` — shared loading row (was duplicated per page).
- `PHASE3_STAGE1_INSPECTION.md` — the approved plan (previously untracked).

**Modified (high level)**
- `src/api/types.ts` / `mappers.ts` / `profiles.ts` — wire types (`WireProfileUpdateRequest`,
  `WireSchedule*`, `WireDoctorCreateRequest`, `WireAddCaregiverRequest`), domain inputs,
  mappers (`toProfileUpdateBody`, `toSchedule*`, `toDoctorCreateBody`,
  `toCaregiverLinkBody`), services (`updateProfile`, `linkCaregiver`, `addDoctor`).
  Wire types stay separate from domain types; all casing lives in mappers.
- `src/features/appointments/AppointmentSetupPage.tsx` — full rewrite: outer state machine
  (loading / error / no-profile / no-selection / schedules-loading / schedules-error /
  form keyed by `profile.id`) + four independent forms; 422 field errors mapped to inputs
  (name/age/timezone localized), 404/409 link errors mapped to friendly messages,
  post-link profile refetch (link returns a message, M7).
- `src/features/dashboard/DashboardPage.tsx` — greeting from the signed-in account,
  contact cards from the selected profile with loading/error/no-profile/no-selection/
  empty states (empty caregiver/doctor text instead of fabricated values).
- `src/features/appointments/AppointmentsPage.tsx` — setup summary card from API data
  with the same state branches; question label/text fall back honestly
  (`profile.name ?? user.name`, doctor → "your doctor").
- `src/features/profiles/ProfilesPage.tsx` — consumes `SetupDataContext` (one shared
  fetch), adds explicit **Select profile** button + **Selected** badge + hint banner for
  caregivers; elderly auto-use their own profile (no pointless select control).
- `src/features/routine/RoutinePage.tsx`, `RoutineReportPage.tsx`,
  `src/features/companion/CompanionPage.tsx`, `HelpModePage.tsx` — name/contact source
  swaps with `profile ?? user` fallbacks and localized empty text; mock behaviour intact.
- `src/state/AppState.tsx`, `src/data/mockData.ts`, `src/data/types.ts` — setup seeds and
  dead types removed; `bookingRequestDraft.to` now inlines the demo address (was
  `mockDoctor.email`); cycle/tasks/completions untouched.
- `src/components/layout/AppShell.tsx` — the "nothing is saved online" demo footer is now
  suppressed on **both** live screens (`/profiles`, `/appointments/setup`) where it would
  be false (it already was for `/profiles` since Stage 0).
- `src/i18n/translations.ts` — 41 new keys × 3 languages; 2 stale keys removed × 3.
- `src/App.tsx` — `SetupDataProvider` mounted between `AuthProvider` and `AppStateProvider`.
- `src/config/app.ts` — stale comment referencing `mockSchedule` reworded.

---

## 4. Verification (actual results)

### 4.1 Automated gates — all green

| Gate | Command | Result |
|------|---------|--------|
| Typecheck | `npm run typecheck` | ✅ clean |
| Lint | `npm run lint` | ✅ clean (no errors, no warnings) |
| Unit tests | `npm test` | ✅ **39 passed** (25 pre-existing + **14 new**: 6 dedupe, 8 mappers) |
| Build | `npm run build` | ✅ 467.94 kB gzip 131.50 kB |
| Backend | `python -m pytest -q` | ✅ **103 passed** (unchanged; no backend edits) |

### 4.2 Live contract smoke — **24/24 passed**

Scripted against the running backend on `127.0.0.1:8001` covering: register/login,
profile create, caregiver link **201** + repeat **409** + unknown email **404**,
caregiver list returns both linked profiles, post-link refetch shows the caregiver,
caregiver PUT persists fields, PUT without age keeps `age=70`, invalid timezone →
**422 keyed on `timezone`**, valid timezone → 200, schedules GET empty → POST 201 →
PUT 200 → still exactly **1** schedule, unknown profile → 404, doctor POST 201 +
refetch, elderly sees only own profile, caregiver POST profile → 403, no token → 401.

> **Contract correction found:** the caregiver-link endpoint returns **201**, not 202.
> The inspection report recorded 201 correctly; my service doc-comment said 202 and was
> fixed. Client code accepts any 2xx, so behaviour was already correct.

### 4.3 Manual browser scenarios — all 11 performed and observed

Browser: Vite dev (`localhost:5173/5174`) → backend `127.0.0.1:8001`. Test accounts:
`s1-elder1-5e42fcfa@`, `s1-elder2-5e42fcfa@`, `s1-carer-5e42fcfa@`,
`s1-carer2-5e42fcfa@`, `s1-elder-none@example.com` (password `secret123`).

| # | Scenario | Observed result |
|---|----------|-----------------|
| 1 | Elderly profile load & edit | Profile form prefilled from API; phone edited → "Profile saved." toast → server shows `+91 90000 77777`; age stayed 70; timezone stayed `Asia/Kolkata`. |
| 2 | Caregiver multi-profile selection | Profiles page: hint banner ("nothing is chosen for you"), both cards with **Select profile**, no pre-selection. Dashboard pre-selection: "Choose a profile" banner, **no elder data leaked**. Select → toast + **Selected** badge + `localStorage=14`. Setup/dashboard then show profile 14 only. Switch to profile 15 → setup banner "Editing the setup for Smoke Elder Two", its own schedules/caregivers/doctors; refresh keeps selection 15. |
| 3 | Caregiver timezone / link restrictions | Caregiver setup: **no** timezone input (read-only "Asia/Kolkata"), **no** link form or heading, correct `editingProfile` banner. Elderly owner sees both. |
| 4 | Schedule create → update, no duplicates | Elder2 (none): save → "Schedule created." → hint flips to "update" → save again → "Schedule updated." → API: **exactly 1** schedule (id 6). Elder1 (exists): PUT path → API: still 1 schedule (id 5), day 9→12. |
| 5 | Doctor dedupe | Elder1: identical Dr. Smoke → toast "This doctor contact is already saved — nothing was added.", list unchanged. Elder2: first save creates ("Doctor contact saved.", form clears), identical re-save blocked, count stays 1. |
| 6 | Caregiver link by email | Valid new caregiver → "Caregiver linked to this profile." → **refetch** shows both linked caregivers; form cleared. |
| 7 | Unknown email 404 | `ghost-nobody@example.com` → "No Care Compass account exists with that email address. Check the spelling and try again." |
| 8 | Invalid timezone field error | `Bad/Zone` → save → `aria-invalid=true` + field error "Enter a valid time zone, for example Asia/Kolkata." (backend 422 mapped, localized). |
| 9 | Survive refresh | Full reload keeps phone/age/timezone/schedule values, session, and profile selection. |
| 10 | No-profile state | Fresh elderly: dashboard **and** setup show "No profile yet … Create a profile" banner → Profiles create form → after creating (age 81 persisted), setup renders the full form with "No schedule yet" hint. |
| 11 | Stage 0 auth regression | Login/logout/refresh-session, `/login` → `from ?? '/profiles'` landing, JWT restore — all intact; 401 handling unit-covered. |

**Additional checks performed:** Appointments summary real-data rendering (name, `None yet.`
×2, "No recurring schedule set up yet."), no-selection branch (banner, no value leak),
Day-3 question fallback ("…to your doctor?" with no doctor saved), demo footer suppressed
on live screens, elderly never sees a Select control, caregiver with links works after
switching profiles and reloading.

### 4.4 Not live-simulated (stated honestly)

- **Fetch-failure (error) branches** were not triggered live (would require killing the
  backend mid-session). They reuse the exact Stage 0 pattern (`describeApiError` banner +
  retry → `reload()`), which was live-tested in Stage 0, and are code-reviewed here.
  Loading / no-profile / no-selection / empty branches **were** all live-observed.
- **403 on the link endpoint** is unreachable through the UI by design (form hidden for
  caregivers — D2/A1); backend 403 role rules were verified in the API smoke, and
  `describeApiError` 403 → localized message is unit-tested.
- A browser-tooling quirk (fill inserting instead of replacing a focused input) caused one
  test-data name to be saved tripled; corrected via API. It is a test-harness artifact,
  not an app defect.

---

## 5. Known limitations / notes for review

1. **Age cannot be cleared via PUT** — the backend skips `None` fields, so blanking age
   leaves the stored value unchanged (documented; D6 chose omission over sending 0).
   UI shows `—` for a null age rather than 0.
2. The global `common.demoBanner` still appears on demo-heavy screens (dashboard,
   appointments cycle, routine, companion). Its wording is scoped to *actions*, which on
   those screens remain simulated (D8 defers the attention list). The footer variant is
   suppressed on the two live screens (§3).
3. `useAppState()` now serves only cycle/tasks/completions; setup state lives exclusively
   in `SetupDataContext` — no data flows between mock and real layers.
4. Test fixtures were created in the dev DB (accounts listed in §4.3) for review; no
   production data exists. The simulated appointment cycle was advanced to Day 3 during
   testing (in-memory demo state; resets on reload).
5. Servers left running for your review: backend `127.0.0.1:8001`, Vite `localhost:5173`.

---

## 6. Scope compliance

- ✅ Out-of-scope areas untouched: cycles/agent actions, routines, daily reports,
  conversations/AI, LLM/STT/TTS, email, notifications, backend endpoints/migrations.
- ✅ Existing mock features still functional (cycle walkthrough, tasks/completions,
  companion chat, help mode, routine reports — all render and were exercised during
  navigation).
- ✅ No new dependencies; design system, responsive layout and accessibility patterns
  preserved (labels, `aria-invalid`, `aria-live` toasts/loading rows, focus-to-first-error).
- ✅ No hardcoded profile/caregiver ids; no plaintext secrets; no fake contact data
  introduced; no false "saved online"/"email sent" labels (removed the two stale demo
  toast keys and scoped the footer disclaimer).

---

**Stage 1 complete and verified — stopping here for review. Stage 2 not started.**
