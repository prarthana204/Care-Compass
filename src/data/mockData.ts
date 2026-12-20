import type { AppointmentCycle, AppointmentRecord } from './types'
import {
  DEMO_DENTAL_VISIT_LABEL,
  DEMO_KEY_DATES,
  DEMO_NEXT_VISIT_LABEL,
  DEMO_PAST_VISIT_LABEL,
  DEMO_VISIT_DATE,
  DEMO_VISIT_DATE_LABEL,
  DEMO_VISIT_TIME,
} from '../config/app'

/**
 * ALL content in this file is mock data for the Phase 1 demo.
 * No real people, doctors, emails or phone numbers are used.
 *
 * The former profile / caregiver / doctor / schedule seeds were retired in
 * Phase 3 Stage 1 — that data now comes from the API (SetupDataContext).
 * The daily-routine task/completion seeds were retired in Phase 3
 * Stage 2 — live tasks come from the API (RoutineDataContext) and the
 * sample report keeps its own copy in `demoRoutine.ts`.
 */

const bookingRequestDraft = {
  // Fixed demo address (the mock doctor export was retired in Stage 1).
  to: 'appointments.cityheart@example.com',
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
