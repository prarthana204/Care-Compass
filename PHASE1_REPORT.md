# Phase 1 Report — Elderly Care Coordination Frontend

**Date:** 1 November 2026
**Scope:** Phase 1 only — project setup, shared layout/navigation, dashboard, reusable UI components, and screens for the three core features, all on mock data. No backend, no real AI/speech/email/notifications/scheduling.
**Working name:** "Care Compass" (temporary label, single source: `src/config/app.ts`)

---

## 1. Files created / changed

The folder was empty except `.git/` (from `git init`), so nothing of the user's existed to preserve. Everything below is new unless marked *changed*.

### Project root
| File | Purpose |
|---|---|
| `package.json` | Renamed from scaffold's `scaffold`, added `typecheck` script *(changed)* |
| `vite.config.ts` | Added `@tailwindcss/vite` plugin *(changed)* |
| `index.html` | Title, description, theme colour, Atkinson Hyperlegible font, lang="en" *(changed)* |
| `tsconfig.app.json` | Enabled `"strict": true` *(changed)* |
| `.oxlintrc.json`, `tsconfig.json`, `tsconfig.node.json`, `.gitignore` | Kept from Vite scaffold (unchanged) |
| `README.md` | Rewritten: install/run instructions *(changed)* |
| `PHASE1_REPORT.md` | This file (new) |
| `public/favicon.svg` | Replaced scaffold icon with a neutral heart/pulse icon *(changed)* |

### `src/` (30 files)
| File | Purpose |
|---|---|
| `main.tsx`, `App.tsx` | Entry point, providers (language → toast → app state), router, not-found page |
| `index.css` | Tailwind 4 import, design tokens (`@theme`), 18px base font, focus/reduced-motion |
| `config/app.ts` | Temporary app name, working label, fixed demo date |
| `data/types.ts` | Domain types (`CycleStage`, `AppointmentCycle`, `DailyTask`, `ChatMessage`, …) |
| `data/mockData.ts` | All mock data (people, doctor, schedule, email draft, appointments, tasks) |
| `i18n/translations.ts` | ~190 string keys × English / हिन्दी / বাংলা + helpers |
| `i18n/LanguageContext.tsx` | Language state, `t()` with `{placeholder}` interpolation, `<html lang>` sync, localStorage |
| `state/AppState.tsx` | In-memory demo state: setup form values, appointment cycle stage machine, task CRUD, completions |
| `state/ToastProvider.tsx` | `aria-live` toast used for honest "simulated" feedback |
| `components/layout/AppShell.tsx` | Skip link, sticky header, desktop nav, mobile bottom nav, footer |
| `components/layout/LanguageSwitcher.tsx` | Segmented EN / हिन्दी / বাংলা control |
| `components/ui/Button.tsx` | Large accessible button (variants × sizes) |
| `components/ui/buttonStyles.ts` | Shared class builder so `<Link>`s can look like buttons |
| `components/ui/Card.tsx` | `Card`, `CardTitle`, `CardText`, `PageHeader` |
| `components/ui/Badge.tsx` | Tone badges + `SimulatedPill` (honest labelling) |
| `components/ui/Banner.tsx` | Info/success/warning/danger notices with icons |
| `components/ui/Field.tsx` | `TextField`, `TextAreaField`, `SelectField`, `Field`, `DetailRow` |
| `components/ui/Modal.tsx` | Focus-managed dialog (Escape/backdrop close, focus restore) |
| `features/dashboard/DashboardPage.tsx` | Home screen |
| `features/appointments/AppointmentsPage.tsx` | Cycle state machine UI, timeline, log, records, draft modal |
| `features/appointments/AppointmentSetupPage.tsx` | Configuration form with validation |
| `features/routine/RoutineTabs.tsx` | Shared sub-navigation for the routine feature |
| `features/routine/RoutinePage.tsx` | Elderly checklist (big tap targets) |
| `features/routine/TaskManagerPage.tsx` | Caregiver task add/edit/remove modals |
| `features/routine/RoutineReportPage.tsx` | Family end-of-day report |
| `features/companion/ModeSwitch.tsx` | Two visually distinct mode cards (talk = blue, help = red) |
| `features/companion/ChatPanel.tsx` | Message log, composer, Speak/Repeat/End controls, ended state |
| `features/companion/CompanionPage.tsx` | Talk mode with canned keyword-matched replies |
| `features/companion/HelpModePage.tsx` | Help mode: emergency card, three safety topics, safety replies |

**Deleted:** `src/App.css`, `src/assets/*`, `public/icons.svg` (unused scaffold leftovers).

## 2. Stack and setup commands

```bash
npm create vite@latest scaffold -- --template react-ts   # scaffolded, then files moved to project root
npm install
npm install tailwindcss @tailwindcss/vite
npm install react-router-dom lucide-react
```

| Layer | Version (installed) |
|---|---|
| React / React DOM | 19.3.1 |
| TypeScript (strict) | ~7.0.2 |
| Vite | 8.3.5 |
| Tailwind CSS + `@tailwindcss/vite` | 4.3.3 |
| react-router-dom | 7.18.5 |
| lucide-react | 1.66.0 |
| oxlint (lint) | 1.89.0 |
| Node / npm used | 26.1.0 / 11.13.0 |

## 3. Screens / components implemented

**Shared layout**
- Skip-to-content link, sticky header (logo, working label, language switcher on ≥sm, persistent red **I need help** button), desktop top nav (Home / Doctor visits / Daily routine / Talk to companion), fixed mobile bottom nav with icons, footer with demo disclaimer + full language switcher.
- Reusable: `Button`, `buttonStyles`, `Card`/`CardTitle`/`CardText`/`PageHeader`, `Badge`/`SimulatedPill`, `Banner`, `Field`/`TextField`/`TextAreaField`/`SelectField`/`DetailRow`, `Modal`, `ToastProvider`.

**Dashboard (`/`)** — greeting, mock-data pill, demo banner, "Needs attention today" list, three feature cards with live status badges, contacts (caregiver + doctor), routine progress shortcut.

**Feature 1 — Appointments**
- `/appointments/setup` — full configuration form (elderly details, caregiver contact, doctor contact, recurring schedule) with required-field validation and honest save toast.
- `/appointments` — setup summary, **current cycle panel** whose controls change with the stage (`day1Reminder → day3Question → requestSent | requestDeclined | elderlyNoResponse → awaitingDoctorReply → confirmed`, plus `bookedDirectly`), prepared **email draft modal**, a 5-step **"How this cycle works"** timeline with Done/Now/Later/Skipped/Not sent states, an **agent log**, "If nobody answers" fallback card, and a tracked-visits list with statuses.

**Feature 2 — Daily routine**
- `/routine` — large tap cards, progress bar with `aria-valuenow`, per-task reported timestamp, "undo tap", self-report note, reset-day.
- `/routine/tasks` — add / edit / remove tasks with validation and delete confirmation (live on the checklist immediately).
- `/routine/report` — summary counters (reported / not reported / total), per-task rows, sample report header, footnote about non-verification, share button with honest toast.

**Feature 3 — Companion**
- `/companion/talk` — mode switch, chat log with language-tagged bubbles, text composer, **Speak / Repeat / End conversation** controls, listening indicator, end-confirmation dialog, restart, disclaimers.
- `/companion/help` — distinct red mode, emergency guidance with **disabled** "Call emergency services" button, "Contact my caregiver" (simulated toast), three large safety topics, safety-tagged replies, notice that help mode contacts nobody by itself.

## 4. What is mock-only / simulated

Everything interactive is simulated; the UI says so on every screen (demo banners, `Simulated` / `Mock data` pills, toasts).

- **No network calls at all.** Emails, calls, texts, doctor replies, caregiver nudges and report sharing only update in-memory React state and show a toast/banner.
- **Appointment agent:** fixed demo date (1 Nov 2026), mock email draft, mock doctor reply text, user-driven stage buttons ("Simulate the doctor's reply") instead of real timers — the Day-1/Day-3 rules are displayed and can be walked through, not scheduled.
- **Routine:** 7 built-in tasks with mock reported-timestamps; taps are self-reported only; report is a labelled sample.
- **Companion:** replies are pre-written, keyword-matched canned strings (no AI). "Speak" inserts a sample sentence after a delay; "Repeat" shows a toast. No microphone, speaker, speech recognition or TTS is touched.
- **Persistence:** none (except the chosen language in `localStorage`). A page refresh resets everything to mock data.
- **Honesty rules kept:** a request email is always labelled "not confirmed"; task taps are labelled self-reported/not independently verified; the emergency call button is visibly disabled.

## 5. Checks actually run and results

| # | Command / check | Result |
|---|---|---|
| 1 | `npm run lint` (oxlint) | **PASS** — exit 0, 0 errors, 0 warnings (fixed 4 `react/only-export-components` warnings by extracting `buttonStyles` and adding justified disables for context hooks) |
| 2 | `npm run typecheck` (`tsc -b`, strict) | **PASS** — exit 0, no errors (fixed 2 unused-symbol errors earlier) |
| 3 | `npm run build` (`tsc -b && vite build`) | **PASS** — exit 0; `dist/`: index.html 1.05 kB, CSS 22.05 kB (gzip 5.35 kB), JS 399.45 kB (gzip 116.64 kB), built in 0.95 s |
| 4 | Dev-server smoke test (`npm run dev`, browser) | **PASS** — all 8 routes render, no console errors/warnings |
| 5 | Interaction tests (scripted in browser) | **PASS** — see list below |
| 6 | Lighthouse audit (dashboard) | Accessibility **1.0**, Best Practices **1.0**, SEO **0.8** (only failure: missing `robots.txt`) |
| 7 | Layout measurements (8 routes, 897 px window) | **PASS** — 0 px horizontal overflow everywhere (fixed one real 149 px overflow from long email/clinic values), body text 18 px, h1 41.4 px, no text < 15 px, smallest button 54 px tall |

Interaction tests verified in the browser:
- Routine: tap toggles task → progress 3 → 4, button flips to "Undo my tap".
- Appointments: full path Day 1 → Day 3 question (Yes / No / No answer buttons present) → "Yes" shows *request sent, not confirmed* → simulated doctor reply → confirmed with reply text and 9 log entries.
- Companion: text send → canned medication-safety reply + input cleared; **Speak** → "Listening…" → sample sentence appended; **End conversation** → confirm dialog → ended state → restart works.
- Language: switching to हिन्दी and বাংলा changes `<html lang>`, nav, headings and buttons; switching back restores English.
- Help mode: topic tap → safety-tagged "I am not a doctor…" reply; emergency button is `disabled`; caregiver button shows "Simulated only — no call or message was actually placed."
- Task CRUD: empty submit shows both validation errors; add → toast + task appears; edit → prefilled modal → rename applied; remove → confirmation dialog → task gone + toast.
- Setup form: clearing the 3 required fields blocks submission with 3 inline errors; valid submit navigates back with save toast and summary updates.

## 6. Known issues / limitations

1. **Mobile layout not pixel-tested.** No viewport-emulation tool was available here; responsiveness relies on Tailwind breakpoints (`md:`/`sm:`) and was verified structurally plus overflow checks at a 897 px window — please spot-check at 375 px in Phase 2.
2. **SEO score 0.8** — `robots.txt` is missing. Expected for a local demo; add one only if deployed.
3. **Bundle 399 kB JS** (React + router + icons, no code-splitting). Fine for a demo; consider route-level splitting later.
4. **Google Fonts** is loaded from CDN; offline environments fall back to Verdana/system fonts (layout unaffected).
5. **Companion intent matching is keyword-based** and English/हिन्दी/বাংলা keyword lists are minimal — unknown phrases get the fallback reply. Intentional for Phase 1.
6. **Caregiver-created tasks** keep the language they were typed in (only the built-in mock tasks are localized).
7. **No persistence** — refreshing resets all demo state (language choice is the only saved item).
8. `CircleHelp`/`Trash2`-style older icon names were avoided — lucide-react v1 naming (`Trash`, `CircleCheckBig`, `TriangleAlert`) is used throughout.

## 7. Feature checklist — how each of the three features is represented

### 1. Smart recurring doctor appointment agent
| Requirement | Where / how | Status |
|---|---|---|
| Caregiver configures elderly person's details | `/appointments/setup` "About the elderly person" (name, age, phone, address, notes) | ✅ |
| Caregiver contact | Setup form "Family caregiver" (name, relationship, phone, email) + dashboard contacts card | ✅ |
| Doctor's contact | Setup form "Doctor" (name, specialty, clinic, phone, email) + summary | ✅ |
| Recurring schedule | Setup form "Recurring schedule" (monthly/weekly, day of month, time, reason); mock = monthly on the 5th | ✅ |
| Remind caregiver on the 1st + prepare email draft | Stage `day1Reminder`: "Day 1: reminder for the caregiver" + "View the prepared email draft" modal | ✅ |
| If no booking by the 3rd → ask elderly Yes/No | Stage `day3Question` with large **Yes / No / No answer yet** buttons and the question shown to the person | ✅ |
| Yes → send prepared request email to the doctor | Stage `requestSent`, copy explicitly says *request, not a confirmed appointment* | ✅ |
| No → do not send, inform caregiver | Stage `requestDeclined` + log entry "Nothing was sent to the doctor" | ✅ |
| Track the request, notify family on doctor reply | Stage `awaitingDoctorReply` → `confirmed` (simulated reply text + "family has been notified" + log) | ✅ |
| Request ≠ confirmed appointment | `CycleStage` separation, banner "a sent request is not a confirmation", status badges (`requested` vs `confirmed`) | ✅ |
| Plan for no response from elderly or doctor | Stage `elderlyNoResponse` ("question stays open") + `awaitingDoctorReply` nudge + "If nobody answers" card | ✅ |
| Only display screens and mock states in this phase | All actions are local-state transitions labelled **Simulated** | ✅ |

### 2. Personalized daily routine checklist & family report
| Requirement | Where / how | Status |
|---|---|---|
| Caregiver configures reusable daily tasks | `/routine/tasks` task setup with name/time/notes | ✅ |
| Add / edit / remove at any time | Add & edit modal, remove with confirmation; changes appear on the checklist immediately | ✅ |
| Elderly person taps tasks when completed | `/routine` large "Tap when done" buttons (≥54 px), `aria-pressed` | ✅ |
| Show task statuses | Reported complete (with timestamp) vs "Not reported yet" badges, progress bar with counts | ✅ |
| Sample end-of-day report for family | `/routine/report`: summary counters, per-task rows, "Generated at 9:00 PM — sample data" | ✅ |
| Taps are self-reported, not verified | "A tap means you told the app the task is done. Nobody has checked it separately." + report footnote | ✅ |
| Mock data | 7 built-in tasks + 3 pre-reported completions | ✅ |

### 3. Multilingual voice companion & assistance agent
| Requirement | Where / how | Status |
|---|---|---|
| Separate "Talk to my companion" and "I need help" modes | Two distinct routes (`/companion/talk`, `/companion/help`) + visually distinct mode cards (blue vs red) and a persistent header help button | ✅ |
| Bengali, Hindi, English in the UI | Full UI in en/hi/bn (`src/i18n/translations.ts`), header + footer + companion-page switchers, `<html lang>` follows | ✅ |
| Text chat as an alternative | Message composer with Send in both modes | ✅ |
| Microphone control | Large **Speak** button with "Listening…" simulated state in both modes | ✅ |
| Spoken response | Design slot present: replies show a language tag, **Repeat** triggers the "repeating (simulated speech)" behaviour, speech note explains nothing is connected | ✅ |
| Repeat control | **Repeat the last answer** button in both modes (toast: simulated speech) | ✅ |
| End-conversation control | **End conversation** button with confirmation dialog, ended state, "Start a new conversation" | ✅ |
| Help mode safety-conscious for medical questions | Red styling, emergency banner, disabled emergency-call button, "I am not a doctor… do not change medicine… call your doctor" safety replies tagged **Safety message** | ✅ |
| No real speech or AI services | Canned keyword-matched replies, explicit disclaimers on screen | ✅ |

**Phase 1 is complete. Phase 2 not started.**
