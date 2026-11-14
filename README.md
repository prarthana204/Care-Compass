# Care Compass (working title) — elderly care coordination frontend

A **frontend-only demo** of an elderly care coordination web app, shared between an
elderly person living alone and a distant family caregiver.

> **Phases 1–3 complete (frontend QA done).** Everything on screen is
> simulated with mock data. There is no backend, no real AI or speech service,
> and nothing is emailed, called, texted, scheduled or stored online. The app
> name is a temporary label — it is defined in one place:
> [`src/config/app.ts`](src/config/app.ts), which also holds the **fixed demo
> date** (today = Sunday, 1 November 2026; next visit = Thursday, 5 November
> 2026) used everywhere in the UI.

## The three core features

1. **Smart recurring doctor appointment agent** — caregiver setup (elderly person,
   caregiver, doctor, recurring schedule), Day-1 reminder with a prepared email
   draft, Day-3 Yes/No question, request tracking (a request is never shown as a
   confirmed appointment), doctor reply + family notification, and fallbacks for
   no answer. The cycle follows an explicit transition table
   ([`src/data/cycleTransitions.ts`](src/data/cycleTransitions.ts)) so invalid
   stage jumps are rejected, and the activity log is translated in all three
   languages.
2. **Personalized daily routine checklist & family report** — caregiver can add,
   edit and remove tasks at any time (edits preserve a task's active state and
   don't disturb other tasks), the elderly person taps tasks as done with an undo
   for accidental taps, and a sample end-of-day report shows what was *reported*
   vs *not reported*.
3. **Multilingual voice companion & assistance agent** — two separate modes
   ("Talk to my companion" and "I need help"), English / हिन्दी / বাংলा UI,
   text chat, and designed microphone / spoken-response / repeat / end controls.
   The help mode is safety-conscious and never gives medical advice.

## Requirements

- **Node.js 20.19+ or 22.12+** for `npm run dev`, `build`, `lint` and
  `typecheck` (the engines requirement of Vite 8 / oxlint)
- **Node.js 22.18+** additionally required for `npm test`, which runs the
  TypeScript test file directly using Node's built-in type stripping
- npm 11+ (bundled with recent Node releases works)
- Verified on Node 26.1.0 / npm 11.13.0 — **Node 22.18+ is the practical
  minimum that covers every command**

## Install and run

```bash
# 1. install dependencies
npm install

# 2. start the dev server (hot reload)
npm run dev
```

Open <http://localhost:5173> in a browser.

## Other commands

```bash
npm run build      # type-check (tsc -b) + production build into dist/
npm run preview    # serve the production build locally
npm run lint       # oxlint
npm run typecheck  # TypeScript project build check only
npm test           # unit tests for the appointment-cycle transition rules
```

## Stack

| Piece            | Choice                                                     |
| ---------------- | ---------------------------------------------------------- |
| Framework        | React 19 + TypeScript (strict), Vite 8                     |
| Styling          | Tailwind CSS 4 (`@tailwindcss/vite`), custom design tokens |
| Icons            | lucide-react                                               |
| Routing          | react-router-dom 7                                         |
| Linting          | oxlint                                                     |
| Fonts            | Atkinson Hyperlegible (Google Fonts) with system fallback  |

## UI notes

- Large base text (18px root font), big buttons (≥ 54px tall), high-contrast
  palette, visible focus outlines, and reduced-motion support.
- Desktop: top navigation. Mobile: fixed bottom navigation + always-visible
  "I need help" button in the header.
- The interface language switcher (English / हिन्दी / বাংলা) lives in the header
  and the footer; the choice is remembered in `localStorage`.

## Project structure

```
src/
  components/layout/   App shell, header/nav/footer, language switcher
  components/ui/       Reusable Button, Card, Banner, Badge, Field, Modal
  config/app.ts        Temporary app name + all fixed demo dates (single source)
  data/                Types, mock data, appointment-cycle transition rules (+ tests)
  features/            dashboard | appointments | routine | companion pages
  i18n/                Translations (en/hi/bn) + language context
  state/               In-memory demo state (appointments, tasks) + toasts
```

See [`PHASE1_REPORT.md`](PHASE1_REPORT.md) for the full Phase 1 report,
[`PHASE2_REPORT.md`](PHASE2_REPORT.md) for the Phase 2 refinements and
[`FRONTEND_QA_REPORT.md`](FRONTEND_QA_REPORT.md) for the final requirement
audit, the demo-date decision, responsive/accessibility results, security
review, the proposed backend integration plan and known limitations.
