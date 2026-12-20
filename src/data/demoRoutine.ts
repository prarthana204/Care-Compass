import type { DailyTask } from './types'
// Explicit `.ts` so the pure Node test runner can resolve it too (Vite and
// tsc both accept it — `allowImportingTsExtensions`).
import { DEMO_TODAY_ISO } from '../config/app.ts'

/**
 * Demo-only sample data for the SAMPLE report section of the family report
 * tab (`/routine/report`).
 *
 * Stage 3: the report page shows the real backend report first; this module
 * powers the clearly labelled "Sample report" card below it (its own pill,
 * banner, fictional person and simulated Share button). The sample must
 * never be presented as an actual user's report, never be finalized and
 * never mix into backend report responses or history. No real people or
 * data are used.
 */

/**
 * The fictional person the sample describes (Stage 3 decision 9) — kept
 * deliberately separate from any real profile in `SetupDataContext`.
 */
export const demoReportPerson = {
  name: 'Ashwini Sharma',
  age: 78,
}

export const demoRoutineTasks: DailyTask[] = [
  {
    id: 'task-1',
    title: 'Take blood-pressure medicine',
    titleByLang: {
      en: 'Take blood-pressure medicine',
      hi: 'रक्तचाप की दवा लें',
      bn: 'রক্তচাপের ওষুধ খান',
    },
    minutes: 8 * 60,
    timeLabel: '8:00 AM',
    notes: 'One tablet, after breakfast.',
    active: true,
  },
  {
    id: 'task-2',
    title: 'Eat breakfast',
    titleByLang: {
      en: 'Eat breakfast',
      hi: 'नाश्ता करें',
      bn: 'নাশতা করুন',
    },
    minutes: 8 * 60 + 30,
    timeLabel: '8:30 AM',
    notes: 'Low-salt meal prepared by the helper.',
    active: true,
  },
  {
    id: 'task-3',
    title: 'Morning walk (10 minutes)',
    titleByLang: {
      en: 'Morning walk (10 minutes)',
      hi: 'सुबह की सैर (10 मिनट)',
      bn: 'সকালের হাঁটা (১০ মিনিট)',
    },
    minutes: 9 * 60 + 30,
    timeLabel: '9:30 AM',
    notes: 'Walk with the stick, inside the compound.',
    active: true,
  },
  {
    id: 'task-4',
    title: 'Drink water (8 glasses today)',
    titleByLang: {
      en: 'Drink water (8 glasses today)',
      hi: 'पानी पिएं (आज 8 गिलास)',
      bn: 'পানি খান (আজ ৮ গ্লাস)',
    },
    minutes: 12 * 60,
    timeLabel: 'Through the day',
    notes: 'Keep a jug on the table.',
    active: true,
  },
  {
    id: 'task-5',
    title: 'Eat lunch',
    titleByLang: {
      en: 'Eat lunch',
      hi: 'दोपहर का खाना खाएं',
      bn: 'দুপুরের খাবার খান',
    },
    minutes: 13 * 60,
    timeLabel: '1:00 PM',
    notes: '',
    active: true,
  },
  {
    id: 'task-6',
    title: 'Evening call with family',
    titleByLang: {
      en: 'Evening call with family',
      hi: 'शाम को परिवार से बात करें',
      bn: 'সন্ধ্যায় পরিবারের সাথে কথা বলুন',
    },
    minutes: 18 * 60,
    timeLabel: '6:00 PM',
    notes: 'Anita usually calls at 6 pm.',
    active: true,
  },
  {
    id: 'task-7',
    title: 'Take diabetes medicine',
    titleByLang: {
      en: 'Take diabetes medicine',
      hi: 'शुगर की दवा लें',
      bn: 'ডায়াবেটিসের ওষুধ খান',
    },
    minutes: 20 * 60,
    timeLabel: '8:00 PM',
    notes: 'After dinner.',
    active: true,
  },
]

/** Sample task id -> ISO timestamp of the simulated "tap" (demo report only). */
export const demoRoutineCompletions: Record<string, string> = {
  'task-1': `${DEMO_TODAY_ISO}T08:05:00`,
  'task-2': `${DEMO_TODAY_ISO}T08:40:00`,
  'task-3': `${DEMO_TODAY_ISO}T09:35:00`,
}
