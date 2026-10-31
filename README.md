# Care Compass (working title) — elderly care coordination frontend

A **frontend-only demo** of an elderly care coordination web app, shared between an
elderly person living alone and a distant family caregiver.

> **Phase 1 only.** Everything on screen is simulated with mock data. There is no
> backend, no real AI or speech service, and nothing is emailed, called, texted,
> scheduled or stored online. The app name is a temporary label — it is defined in
> one place: [`src/config/app.ts`](src/config/app.ts).

## The three core features

1. **Smart recurring doctor appointment agent** — caregiver setup (elderly person,
   caregiver, doctor, recurring schedule), Day-1 reminder with a prepared email
   draft, Day-3 Yes/No question, request tracking (a request is never shown as a
   confirmed appointment), doctor reply + family notification, and fallbacks for
   no answer.
2. **Personalized daily routine checklist & family report** — caregiver can add,
   edit and remove tasks at any time, the elderly person taps tasks as done, and a
   sample end-of-day report shows what was *reported* vs *not reported*.
3. **Multilingual voice companion & assistance agent** — two separate modes
   ("Talk to my companion" and "I need help"), English / हिन्दी / বাংলा UI,
   text chat, and designed microphone / spoken-response / repeat / end controls.
   The help mode is safety-conscious and never gives medical advice.

## Requirements

- Node.js 20.19+ or 22+ (developed and verified on Node 26.1)
- npm 11+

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
  config/app.ts        Temporary app name / demo date (easy to change)
  data/                Types + believable mock data
  features/            dashboard | appointments | routine | companion pages
  i18n/                Translations (en/hi/bn) + language context
  state/               In-memory demo state (appointments, tasks) + toasts
```

See [`PHASE1_REPORT.md`](PHASE1_REPORT.md) for the full Phase 1 report.
