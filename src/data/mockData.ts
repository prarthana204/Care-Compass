import type {
  AppointmentCycle,
  AppointmentRecord,
  CaregiverContact,
  DailyTask,
  DoctorContact,
  ElderlyProfile,
  RecurringSchedule,
} from './types'
import {
  DEMO_DENTAL_VISIT_LABEL,
  DEMO_KEY_DATES,
  DEMO_NEXT_VISIT_LABEL,
  DEMO_PAST_VISIT_LABEL,
  DEMO_TODAY_ISO,
  DEMO_VISIT_DATE,
  DEMO_VISIT_DATE_LABEL,
  DEMO_VISIT_TIME,
} from '../config/app'

/**
 * ALL content in this file is mock data for the Phase 1 demo.
 * No real people, doctors, emails or phone numbers are used.
 */

export const mockProfile: ElderlyProfile = {
  name: 'Ramesh Patel',
  age: 78,
  phone: '+91 90000 11111',
  address: '12 Lake View Road, Kolkata (demo address)',
  notes: 'Prefers morning appointments. Uses a walking stick. Speaks Hindi at home.',
}

export const mockCaregiver: CaregiverContact = {
  name: 'Anita Patel',
  relationship: 'Daughter (living in Bengaluru)',
  phone: '+91 90000 22222',
  email: 'anita.patel@example.com',
}

export const mockDoctor: DoctorContact = {
  name: 'Dr. S. Sharma',
  specialty: 'Cardiology',
  clinic: 'City Heart Clinic (demo)',
  email: 'appointments.cityheart@example.com',
  phone: '+91 33 4000 5555',
}

export const mockSchedule: RecurringSchedule = {
  frequency: 'monthly',
  dayOfMonth: 5,
  time: '10:30',
  reason: 'Regular heart check-up and blood-pressure review',
}

const bookingRequestDraft = {
  to: mockDoctor.email,
  subject: 'Appointment request for Ramesh Patel — monthly cardiology review',
  body: `Dear Dr. Sharma,

I hope you are well. I am writing to request the next monthly cardiology review for my father, Mr. Ramesh Patel (age 78), who is a regular patient at your clinic.

Preferred slot: ${DEMO_VISIT_DATE_LABEL} at ${DEMO_VISIT_TIME} am.
Reason: regular heart check-up and blood-pressure review.
Contact for confirmation: Anita Patel (daughter) — +91 90000 22222, anita.patel@example.com.

If that slot is not available, please let me know any other convenient time in the same week.

With thanks,
Anita Patel
(Daughter and caregiver)

—
This is a prepared draft created by the demo app. Nothing has been sent yet.`,
}

export const mockCycle: AppointmentCycle = {
  id: 'cycle-2026-11',
  stage: 'day1Reminder',
  cycleLabel: DEMO_NEXT_VISIT_LABEL,
  draft: bookingRequestDraft,
  elderlyAnswered: false,
  keyDates: DEMO_KEY_DATES,
  log: [
    {
      id: 'log-1',
      dayKey: 'ap.log.day1Now',
      titleKey: 'ap.log.title1',
      detailKey: 'ap.log.detail1',
      tone: 'info',
    },
  ],
}

export const mockAppointmentRecords: AppointmentRecord[] = [
  {
    id: 'rec-1',
    doctorName: 'Dr. S. Sharma',
    specialty: 'Cardiology',
    when: `Requested for ${DEMO_VISIT_DATE}`,
    status: 'requested',
    note: 'Request email prepared. A request is NOT a confirmed appointment — the doctor has not replied yet.',
  },
  {
    id: 'rec-2',
    doctorName: 'Dr. M. Nair',
    specialty: 'Dental',
    when: DEMO_DENTAL_VISIT_LABEL,
    status: 'confirmed',
    note: 'Doctor replied and confirmed the slot. Family was notified.',
  },
  {
    id: 'rec-3',
    doctorName: 'Dr. S. Sharma',
    specialty: 'Cardiology',
    when: DEMO_PAST_VISIT_LABEL,
    status: 'completed',
    note: 'Visit happened. Blood-pressure report shared with the family.',
  },
  {
    id: 'rec-4',
    doctorName: 'Dr. A. Rao',
    specialty: 'General physician',
    when: 'Follow-up not booked yet',
    status: 'awaiting',
    note: 'Waiting for the doctor’s office to suggest dates. Nudge the caregiver if there is no reply.',
  },
]

export const mockTasks: DailyTask[] = [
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

/** task id -> ISO timestamp when the elderly person tapped "done" (self-reported). */
export const mockCompletions: Record<string, string> = {
  'task-1': `${DEMO_TODAY_ISO}T08:05:00`,
  'task-2': `${DEMO_TODAY_ISO}T08:40:00`,
  'task-3': `${DEMO_TODAY_ISO}T09:35:00`,
}
