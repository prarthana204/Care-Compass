export type LanguageCode = 'en' | 'hi' | 'bn'

/** Localized text used for built-in mock content. */
export type LocalizedText = Record<LanguageCode, string>

export interface ElderlyProfile {
  name: string
  age: number
  phone: string
  address: string
  notes: string
}

export interface CaregiverContact {
  name: string
  relationship: string
  phone: string
  email: string
}

export interface DoctorContact {
  name: string
  specialty: string
  clinic: string
  email: string
  phone: string
}

export type AppointmentFrequency = 'monthly' | 'weekly'

export interface RecurringSchedule {
  frequency: AppointmentFrequency
  /** Day of the month for monthly appointments (1–28 kept safe for every month). */
  dayOfMonth: number
  time: string
  reason: string
}

/**
 * Stage of the current recurring-appointment cycle.
 * A "request" (email asking the doctor for a slot) is NEVER treated as a confirmation.
 */
export type CycleStage =
  /** Day 1: caregiver is reminded to book, and an email draft is prepared. */
  | 'day1Reminder'
  /** Day 3: no booking recorded yet, so the elderly person is asked Yes / No. */
  | 'day3Question'
  /** Elderly said Yes: the prepared request email is sent (simulated). Not confirmed. */
  | 'requestSent'
  /** No reply from the elderly person: caregiver is informed, question stays open. */
  | 'elderlyNoResponse'
  /** Elderly said No: nothing is sent, caregiver is informed. */
  | 'requestDeclined'
  /** Request sent but the doctor has not replied yet; family is nudged. */
  | 'awaitingDoctorReply'
  /** Doctor replied and confirmed a slot; family is notified. */
  | 'confirmed'
  /** Caregiver recorded a booking directly, without the request-email path. */
  | 'bookedDirectly'

export interface DraftEmail {
  to: string
  subject: string
  body: string
}

export interface CycleLogEntry {
  id: string
  /** Keys into the app dictionary (src/i18n/translations.ts). Strings keep `data` free of i18n imports. */
  dayKey: string
  titleKey: string
  detailKey: string
  /** Values for {placeholders} in the detail text (e.g. the doctor's email address). */
  vars?: Record<string, string>
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger'
}

export interface AppointmentCycle {
  id: string
  stage: CycleStage
  cycleLabel: LocalizedText
  draft: DraftEmail
  /** Fixed demo dates of this cycle: reminder day (1st), question day (3rd), visit day. */
  keyDates: LocalizedText[]
  log: CycleLogEntry[]
  /** Set when the doctor has replied (simulated). */
  doctorReply?: string
  /** True once the elderly-person question has actually been answered. */
  elderlyAnswered: boolean
}

export type AppointmentRecordStatus = 'confirmed' | 'requested' | 'completed' | 'awaiting'

export interface AppointmentRecord {
  id: string
  doctorName: string
  specialty: string
  when: string
  status: AppointmentRecordStatus
  note: string
}

export interface DailyTask {
  id: string
  /** Free-text title typed by the caregiver (kept in the caregiver's language). */
  title: string
  /** Built-in mock tasks also carry translations for the elderly person's UI. */
  titleByLang?: LocalizedText
  /** Minutes from midnight, used for sorting. */
  minutes: number
  timeLabel: string
  notes: string
  active: boolean
}

export interface ChatMessage {
  id: string
  author: 'companion' | 'user'
  text: string
  language?: LanguageCode
  safety?: boolean
}
