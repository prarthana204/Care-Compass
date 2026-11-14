# Phase 2 report — Care Compass (working title)

Date: 1 November 2026
Scope: refine and validate the three core feature workflows, test
responsiveness/accessibility, run all checks, and document the results.
No backend, real email/scheduling, or AI integration was added — the app
remains a frontend-only simulation on top of the Phase 1 foundation.

---

## 1. What changed in Phase 2

### 1.1 Appointment cycle: explicit, validated transitions

- **New:** `src/data/cycleTransitions.ts` — a pure transition table
  (`VALID_TRANSITIONS`, `ALL_CYCLE_STAGES`, `isValidTransition()`). Every allowed
  stage jump for the monthly appointment cycle is declared in one place.
- `src/state/AppState.tsx` now guards `setCycleStage()`:
  - self-transitions are a no-op (no duplicate log entries),
  - invalid jumps are rejected with a `console.warn` in development,
  - `awaitingDoctorReply → day1Reminder` is blocked so an open request can never
    be silently abandoned,
  - `requestSent → confirmed` remains allowed only through the simulated
    doctor-reply path.
- **New:** `src/data/cycleTransitions.test.ts` — 10 unit tests over the table
  (see §5). A `tsconfig.test.json` project was added so the tests are type-checked
  with Node types while the app project stays free of Node globals.

### 1.2 Appointment cycle log and key dates are now translated

- `CycleLogEntry` now stores dictionary keys (`dayKey`/`titleKey`/`detailKey`
  plus optional `vars`) instead of hard-coded English strings; ~30 new
  `ap.log.*` keys were added to all three languages (en/hi/bn).
- `AppointmentCycle` gained `keyDates: LocalizedText[]` and `cycleLabel` is now
  localized. The Appointments page renders a **"Key dates"** strip (Day 1, Day 3,
  visit day) and localizes every log entry, including the doctor's email
  address via a `{doctor}` placeholder (`interpolate()` helper in
  `src/i18n/translations.ts`, now shared by the `t()` function).

### 1.3 Routine: safer task editing

- Editing a task now **preserves its `active` flag** (previously an edit
  re-activated a disabled task).
- Editing a built-in task's **title** drops its built-in hi/bn translations so
  the caregiver's new text is shown in every language; editing only the time or
  notes keeps the built-in localized title.
- A new info banner (`rt.recurNote`) states that tasks repeat daily and that
  editing/removing one task never affects the others.

### 1.4 Responsive and small-text fixes (found by testing, §4)

| Fix | File |
| --- | --- |
| `Badge` gained an opt-in `wrap` prop (default stays single-line) | `components/ui/Badge.tsx` |
| Long badges ("Request sent — not confirmed", progress, cycle label, record status, "Reported at …") wrap instead of overflowing at 320–375px | `DashboardPage`, `AppointmentsPage`, `RoutinePage` |
| Long unbreakable values (doctor's email) no longer set the grid's min-content width (`break-words` → `wrap-anywhere`) | `components/ui/Field.tsx` |
| Bottom-nav tabs can shrink below their label width (`min-w-0`); labels wrap to two lines instead of being cut off; label font 14.4px → 15.3px | `components/layout/AppShell.tsx` |
| Header "working title" label 14.8px → 16.6px | `components/layout/AppShell.tsx` |
| Task editor Edit/Remove button row wraps on very narrow screens | `TaskManagerPage.tsx` |
| Chat input shrinks with its container (`min-w-0`); companion control buttons: `lg` size, icons hidden below `sm`, `min-w-0`, and the 3-column grid only at ≥1280px (their labels need ~230px per column to stay unbroken) | `companion/ChatPanel.tsx` |

---

## 2. Feature 1 verification — recurring appointment cycle

State-level rules are enforced by the transition guard **and** unit-tested
(§5). In the browser (Chrome via the dev server) the following was exercised
end-to-end on `/appointments`; every stage showed exactly the buttons its valid
transitions allow, so no invalid path is reachable through the UI:

| Step exercised | Observed |
| --- | --- |
| Day 1 start | Panel "Day 1: reminder for the caregiver"; timeline step 1 "Now", the rest "Later"; log entry "Reminder sent to caregiver (simulated)"; draft email button available |
| View draft | Modal "Prepared email draft (not sent)" with To/Subject/body; closes correctly |
| Day 1 → "Not booked yet" | Day-3 panel asks one Yes/No question; log entry appended |
| Day 3 → "Yes, send the request" | Request-sent panel explicitly says this is **a request, not a confirmed appointment**; log entry interpolates the doctor's email ("sent to appointments.cityheart@example.com") |
| Request → "Waiting for the doctor's reply" | Awaiting panel; **no "Start the next cycle" button** (an open request cannot be abandoned) |
| "Nudge the caregiver" | Log entry appended; stage unchanged |
| "Simulate the doctor's reply" | Confirmed panel; "family has been notified" |
| Confirmed → "Start the next cycle" | Back to Day 1; log reset to "New cycle started" |
| Day 1 → "I have already booked it" | Booking-recorded panel; request-email steps skipped; restart works |
| Day 3 → "No, do not send it" | Declined panel: **nothing was sent to the doctor**; caregiver informed; can re-ask or record a booking |
| Day 3 → "No answer yet" | No-response panel: question stays open, nothing sent; nudge available; "Ask the question again" returns to Day 3, and the question can then be answered later (Yes → request sent) |
| Duplicate log protection | Answering "No" twice (via re-ask) appended the log only once |
| Language switch | Timeline, key dates, log entries and panels all rendered in हिन्दी and বাংলা (verified visually in Bengali, e.g. "প্রথম দিন — আজ / সেবকের কাছে রিমাইন্ডার পাঠানো হয়েছে (অনুকরণ)") |

---

## 3. Feature 2 verification — daily routine & family report

All exercised in the browser on `/routine`, `/routine/tasks`, `/routine/report`:

| Step exercised | Observed |
| --- | --- |
| Tap "Tap when done" | Progress 3/7 → 4/7 (live region), badge "Reported at 8:05 AM (by you)" |
| Tap "Undo my tap" | Progress back to 3/7, badge "Not reported yet" — self-reported vs not-confirmed distinction intact |
| Edit a task's **time only** | Card and checklist show the new time; title, notes and the task's completion ("Reported at 8:40 AM") all preserved; other tasks untouched (4/7 unchanged) |
| Edit a built-in task's **title** | Checklist shows the caregiver's new text everywhere (built-in translation correctly dropped), completion preserved |
| Add a task | Empty-form save is blocked with inline errors ("Please enter a task name." / "Please enter a time."); valid save adds the task (7 → 8) |
| Family report | Same data: summary 4 reported / 4 missing / 8 total; the new task row reads "Not reported — a gentle reminder may help" |
| Remove the added task | Confirm dialog names the task; 8 → 7; task disappears from the manager, checklist **and** report; summary returns to 4 / 3 / 7 |
| Recurrence note | New banner: every task repeats daily; changing one never affects the others |

The report page reads the same `tasks`/`completions` state as the checklist —
there is one data source, so the report always reflects the same tasks. This is
a data-consistency check, **not** an independent verification of what a real
elderly person would do.

---

## 4. Feature 3 verification — companion & help

| Step exercised | Observed |
| --- | --- |
| Mode distinction | `/companion/talk` and `/companion/help` are separate pages with a shared mode switch; help mode opens with a safety notice |
| Text chat (talk) | Typed message appended; companion reply appears (canned, keyword-matched) |
| Microphone control | "Speak" → listening state (animated dot + "Listening") → stop; clearly simulated |
| Repeat | Toast: "Repeating the last answer (simulated speech)." |
| End conversation | Confirmation dialog ("The chat will be cleared…") → ended state (form gone, controls disabled, "The conversation has ended.") → "Start a new conversation" restores the chat |
| Help topic buttons | "I feel unwell, or I fell" appended the question and a safety-prioritised answer ("call your local emergency number now. Then contact your caregiver…") |
| Medical question via text | "Should I double my medicine dose?" → "I am not a doctor, so I cannot give medical advice. Please do not start, stop or change any medicine on your own. Call your doctor or your caregiver." — no diagnosis or prescription |
| Emergency section | "Call emergency services" is visible but **disabled** (simulated); caregiver call is the actionable path |
| Language switching | UI switches to हिन्दी (mode switch, topics) and back; `<html lang>` follows |

---

## 5. Responsive checks

**Method.** No device-emulation tool was available, so a temporary iframe
harness (`public/responsive-harness.html`, **deleted after testing**) rendered
every route side-by-side at **320px** and **375px** widths. A measurement
script walked the DOM inside each iframe and reported:

- page-level horizontal overflow (`scrollWidth > clientWidth`),
- any element whose bounding box extended past the viewport,
- interactive controls (button/link) shorter than 44px,
- visible text smaller than 15px.

**Routes tested at 320px and 375px:** `/`, `/appointments`, `/appointments/setup`,
`/routine`, `/routine/tasks`, `/routine/report`, `/companion/talk`,
`/companion/help` — each in **English, हिन्दी and বাংলা**. The draft-email modal
and a form modal were also opened at 320px/375px and checked for fit.

**Bugs found and fixed** (details in §1.4): dashboard/appointments/routine badge
overflow (page 422px wide at a 320px viewport), doctor-email grid overflow
(366px), bottom-nav 4th tab pushed off-screen at both widths, task-editor
buttons overflowing at 320px, companion control grid overflowing at 320px
(249px intrinsic button vs 225px available), and two text runs below the 15px
floor (14.4px nav labels, 14.8px header label).

**Final state:** all 8 routes × 3 languages × 2 widths report zero horizontal
overflow, zero controls under 44px, and zero text under 15px. The one flagged
item ("skip to main content" link, 27px) is a false positive — it is visually
hidden until keyboard focus, at which point it renders at its full ~47px height.

Desktop was exercised at the 912px browser window throughout the workflow
testing (§2–§4) plus earlier Phase 1 smoke tests at wide desktop widths; the
companion control grid returns to three columns at ≥1280px.

---

## 6. Test commands and outcomes

Run on Node 26.1 in the project root, after all changes:

| Command | Result |
| --- | --- |
| `npm run lint` | ✅ oxlint — 0 errors, 0 warnings |
| `npm run typecheck` | ✅ `tsc -b` — clean (app, node and new test projects) |
| `npm test` | ✅ 10/10 pass — transition-table tests (coverage: table completeness, Day-1/Day-3/declined/no-response paths, request-never-becomes-confirmed-without-reply, restart rules, self-transition no-op, doctor-reply shortcut scope) |
| `npm run build` | ✅ production build — `dist/` 412 kB JS (118 kB gzip), 22.6 kB CSS (5.4 kB gzip) |

Browser verification: the three workflows in §2–§4 were executed against the
Vite dev server; responsive measurements as described in §5. No other automated
test infrastructure exists — there is no unit/integration test suite beyond the
transition tests, and no real-device or cross-browser testing was performed.

---

## 7. Known limitations and remaining issues

Carried over from Phase 1 (unchanged, out of scope):

- State is in-memory only — a page refresh resets the demo (language choice
  persists via `localStorage`).
- Companion replies are canned and keyword-matched, in one fixed language per
  message; speech input/output are simulated states only.
- Caregiver-entered task titles appear in the language they were typed in
  (deliberate — no translation is invented for user content).
- Mock names/dates are fixed around the documented demo date ("today" = Sunday,
  1 November 2026 — see `src/config/app.ts`); an earlier version of this report
  mentioned "15 October 2026", which was reconciled with the code during the
  Phase 3 QA audit (see FRONTEND_QA_REPORT.md); Google Fonts is loaded from a
  CDN with a system-font fallback.
- No real email, calling, scheduling, or persistence anywhere; every action is
  labelled "simulated" / "demo".

New or refined in Phase 2:

- The doctor-reply step is a manual "simulate" button — no timing/queue
  behaviour is modelled between "request sent" and "awaiting reply".
- `npm test` uses Node's native TypeScript type-stripping (`node --test` with
  `.ts` import extensions); it requires Node ≥ 22.18 (documented requirement:
  20.19+/22+, tested on 26.1).
- Responsive verification used an iframe-based 320/375px harness, not real
  devices or a touch simulator; touch *behaviour* (tap accuracy, zoom) was not
  exercised — only target sizes and layout fit.
- Between ~640–1024px the companion control buttons stack vertically instead of
  sitting in three columns (three columns would force mid-word breaks at those
  widths); they realign into columns at ≥1280px.

---

## 8. Files touched in Phase 2

```
src/data/cycleTransitions.ts          new — transition table
src/data/cycleTransitions.test.ts     new — 10 unit tests
src/data/types.ts                     CycleLogEntry keys, keyDates, localized cycleLabel
src/data/mockData.ts                  localized cycle data + key dates
src/state/AppState.tsx                transition guard; log entries via dictionary keys
src/i18n/translations.ts              ap.log.* / ap.keyDates / rt.recurNote keys (en/hi/bn), interpolate()
src/i18n/LanguageContext.tsx          t() uses shared interpolate()
src/features/appointments/AppointmentsPage.tsx  localized log + key-dates strip
src/features/routine/TaskManagerPage.tsx        active/title-preservation, recur banner, wrap fix
src/features/routine/RoutinePage.tsx            badge wrap
src/features/dashboard/DashboardPage.tsx        badge wrap
src/features/companion/ChatPanel.tsx            responsive control buttons + input
src/components/ui/Badge.tsx                     wrap prop
src/components/ui/Field.tsx                     wrap-anywhere for values
src/components/layout/AppShell.tsx              nav min-w-0 + font sizes
tsconfig.json / tsconfig.app.json / tsconfig.test.json   test project wiring
package.json                          "test" script
README.md                             Phase 2 notes + npm test
```
