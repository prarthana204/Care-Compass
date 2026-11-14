/**
 * Temporary, easy-to-change app identity.
 * The app name is a working label; it is not a final product name.
 */
import type { LocalizedText } from '../data/types'

export const APP_NAME = 'Care Compass'
export const APP_WORKING_LABEL = 'Working title — demo build'

/*
 * ---------------------------------------------------------------------------
 * Fixed demo dates — THE single source of truth for every date in the app.
 * ---------------------------------------------------------------------------
 *
 * Demo "today" is **Sunday, 1 November 2026**. Chosen because:
 *   - it is Day 1 of the current booking cycle, so the dashboard, the
 *     appointment timeline, the agent log ("Day 1 — today") and the family
 *     report all refer to the same day;
 *   - the previous cardiology visit (5 October) is in the past, while the
 *     confirmed dental visit (12 November) and the target cardiology slot are
 *     in the future.
 *
 * The recurring visit is monthly on the **5th** (mockSchedule.dayOfMonth = 5,
 * editable in /appointments/setup). The first 5th after demo-today is
 * **Thursday, 5 November 2026** — the slot this cycle is booking. The agent
 * timeline lines up: Day 1 (1 Nov) reminder → Day 3 (3 Nov) question →
 * request sent → doctor replies on Day 4 (4 Nov) → visit on 5 November.
 *
 * Nothing reads the real system clock for display; every date shown in the UI
 * comes from the constants below (mockData and AppState reference them).
 */
export const DEMO_TODAY: LocalizedText = {
  en: 'Sunday, 1 November 2026',
  hi: 'रविवार, 1 नवम्बर 2026',
  bn: 'রবিবার, ১ নভেম্বর ২০২৬',
}

/** ISO form of demo-today; used for mock "reported at" timestamps. */
export const DEMO_TODAY_ISO = '2026-11-01'

/** The visit this cycle is booking: first occurrence of the recurring day after demo-today. */
export const DEMO_VISIT_DATE = '5 November 2026'
export const DEMO_VISIT_DATE_LABEL = 'Thursday, 5 November 2026'
export const DEMO_VISIT_TIME = '10:30'

/** Localized "next visit" label for the appointment-cycle header. */
export const DEMO_NEXT_VISIT_LABEL: LocalizedText = {
  en: 'Next visit: 5 November 2026',
  hi: 'अगली मुलाक़ात: 5 नवम्बर 2026',
  bn: 'পরবর্তী সাক্ষাৎ: ৫ নভেম্বর ২০২৬',
}

/** The "key dates" strip of the current booking cycle. */
export const DEMO_KEY_DATES: LocalizedText[] = [
  {
    en: 'Day 1 — 1 November: remind the caregiver and prepare the email draft',
    hi: 'पहला दिन — 1 नवम्बर: देखभाल करने वाले को याद दिलाएँ और ईमेल का मसौदा तैयार करें',
    bn: 'প্রথম দিন — ১ নভেম্বর: সেবককে মনে করিয়ে দিন ও ইমেইল খসড়া প্রস্তুত করুন',
  },
  {
    en: 'Day 3 — 3 November: if still unbooked, ask the elderly person Yes / No',
    hi: 'तीसरा दिन — 3 नवम्बर: अभी बुक न हो तो बुज़ुर्ग से हाँ / नहीं पूछें',
    bn: 'তৃতীয় দিন — ৩ নভেম্বর: এখনো বুক না হলে বয়স্ককে হ্যাঁ / না জিজ্ঞাসা করুন',
  },
  {
    en: '5 November 2026, 10:30 — the appointment itself',
    hi: '5 नवम्बर 2026, 10:30 — मुलाक़ात',
    bn: '৫ নভেম্বর ২০২৬, ১০:৩০ — সাক্ষাৎ',
  },
]

/** Other fixed demo dates, used by the mock appointment records and the dashboard notice. */
export const DEMO_DENTAL_VISIT_LABEL = '12 November 2026, 11:00'
export const DEMO_DENTAL_DATE: LocalizedText = {
  en: '12 November',
  hi: '12 नवम्बर',
  bn: '১২ নভেম্বর',
}
export const DEMO_PAST_VISIT_LABEL = '5 October 2026, 10:30'
