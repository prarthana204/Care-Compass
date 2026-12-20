/**
 * Type definitions for the API layer.
 *
 * `Wire*` types mirror the backend JSON exactly (snake_case, as the
 * FastAPI/Pydantic schemas serialize them) — they are the contract.
 * Domain types are the camelCase shapes pages consume; conversion
 * happens exclusively in `mappers.ts`.
 *
 * Sources: backend/app/schemas/auth.py and backend/app/schemas/profiles.py
 */

// ---------------------------------------------------------------------------
// Wire types — snake_case, exactly as the backend responds
// ---------------------------------------------------------------------------

export type WireRole = 'elderly' | 'caregiver'
export type WireLanguage = 'en' | 'hi' | 'bn'

/** `UserPublic` (backend/app/schemas/auth.py). */
export interface WireUser {
  id: number
  email: string
  name: string
  role: string
  language: string
  phone: string
  timezone: string
}

/** `TokenResponse` (POST /api/v1/auth/login). */
export interface WireTokenResponse {
  access_token: string
  token_type: string
  user: WireUser
}

/** `RegisterRequest` (POST /api/v1/auth/register). */
export interface WireRegisterRequest {
  email: string
  password: string
  name: string
  role: WireRole
  language?: WireLanguage
  phone?: string
}

/** `LoginRequest` (POST /api/v1/auth/login). */
export interface WireLoginRequest {
  email: string
  password: string
}

/** `CaregiverSummary` (embedded in ElderlyProfileOut). */
export interface WireCaregiverSummary {
  id: number
  name: string
  email: string
  phone: string
  relationship: string
}

/** `DoctorContactOut` (embedded in ElderlyProfileOut). */
export interface WireDoctorContact {
  id: number
  name: string
  specialty: string
  clinic: string
  email: string
  phone: string
}

/** `ElderlyProfileOut` (backend/app/schemas/profiles.py). */
export interface WireElderlyProfile {
  id: number
  name: string
  email: string
  language: string
  timezone: string
  age: number | null
  phone: string
  address: string
  notes: string
  caregivers: WireCaregiverSummary[]
  doctors: WireDoctorContact[]
  created_at: string
}

/** `ElderlyProfileCreate` (POST /api/v1/profiles/elderly) — all fields optional. */
export interface WireProfileCreateRequest {
  name?: string
  age?: number
  phone?: string
  address?: string
  notes?: string
  language?: WireLanguage
  timezone?: string
}

/** `ElderlyProfileUpdate` (PUT /api/v1/profiles/elderly/{id}) — all fields optional. */
export interface WireProfileUpdateRequest {
  name?: string
  age?: number
  phone?: string
  address?: string
  notes?: string
  language?: WireLanguage
  timezone?: string
}

/** `ScheduleOut` (backend/app/schemas/appointments.py). */
export interface WireSchedule {
  id: number
  elderly_profile_id: number
  frequency: string
  day_of_month: number
  time: string
  reason: string
  created_at: string
}

/** `ScheduleIn` (POST /api/v1/appointments/schedules). */
export interface WireScheduleCreateRequest {
  frequency: string
  day_of_month: number
  time: string
  reason: string
}

/** `ScheduleUpdate` (PUT /api/v1/appointments/schedules/{id}) — all fields optional. */
export interface WireScheduleUpdateRequest {
  frequency?: string
  day_of_month?: number
  time?: string
  reason?: string
}

/** `DoctorContactIn` (POST /api/v1/profiles/elderly/{id}/doctors). */
export interface WireDoctorCreateRequest {
  name: string
  specialty?: string
  clinic?: string
  email?: string
  phone?: string
}

/** `AddCaregiverRequest` (POST /api/v1/profiles/elderly/{id}/caregivers). */
export interface WireAddCaregiverRequest {
  caregiver_email: string
  relationship?: string
}

/** `CompletionOut` (backend/app/schemas/routines.py). */
export interface WireCompletion {
  id: number
  task_id: number
  /** Local-date label (YYYY-MM-DD) — never converted. */
  completed_date: string
  /** Naive UTC instant (no offset) — must be normalized as UTC by mappers. */
  reported_at: string
  /** `self_reported` | `verified` — this stage only ever produces `self_reported`. */
  verification_status: string
}

/** `TaskOut` (backend/app/schemas/routines.py). */
export interface WireTask {
  id: number
  elderly_profile_id: number
  title: string
  time_label: string
  notes: string
  minutes: number
  active: boolean
  completed: boolean
  completion: WireCompletion | null
}

/** `ChecklistOut` (GET /api/v1/routines/tasks). */
export interface WireChecklist {
  /** The elderly person's local date resolved by the backend (YYYY-MM-DD). */
  date: string
  tasks: WireTask[]
  completed_count: number
  active_count: number
}

/** `TaskIn` (POST /api/v1/routines/tasks) — `elderly_profile_id` is a query param. */
export interface WireTaskCreateRequest {
  title: string
  time_label: string
  notes: string
  minutes: number
  active: boolean
}

/** `TaskUpdate` (PATCH /api/v1/routines/tasks/{id}) — all fields optional. */
export interface WireTaskUpdateRequest {
  title?: string
  time_label?: string
  notes?: string
  minutes?: number
}

/** `CompletionActionOut` (POST/DELETE …/completions). */
export interface WireCompletionAction {
  task_id: number
  /** The date the action applied to (elder's local day unless `day` was given). */
  date: string
  completed: boolean
  completion: WireCompletion | null
  created: boolean
  undone: boolean
}

// ---------------------------------------------------------------------------
// Daily reports (Phase 3 Stage 3) — backend/app/schemas/routines.py
// ---------------------------------------------------------------------------

/** `ReportRowOut` — one task's line inside a daily report snapshot. */
export interface WireReportRow {
  task_id: number
  title: string
  time_label: string
  notes: string
  /** Free-form backend string: `self_reported` | `verified` | `not_reported`. */
  status: string
  /** Naive-UTC instant or null (never normalized here — see `toUtcInstant`). */
  reported_at: string | null
  reported_by: string | null
  reported_by_user_id: number | null
}

/**
 * `ReportOut.summary` — server-computed counts. Typed with the exact keys
 * `report_payload` writes; the UI must always render these numbers as-is.
 */
export interface WireReportCounts {
  total: number
  completed: number
  missing: number
  self_reported: number
  verified: number
}

/** `ReportAmendmentOut` — a correction recorded on a (finalized) report. */
export interface WireReportAmendment {
  id: number
  report_date: string
  reason: string
  recorded_by: string | null
  created_at: string
}

/** `ReportOut` — GET /api/v1/routines/reports/{day} and POST …/reports/finalize. */
export interface WireReport {
  date: string
  timezone: string
  generated_at: string
  summary: WireReportCounts
  rows: WireReportRow[]
  finalized: boolean
  finalized_at: string | null
  finalized_by: string | null
  schema_version: number | null
  content_hash: string | null
  amendments: WireReportAmendment[]
}

/** `ReportSummaryOut` — one entry of GET /api/v1/routines/reports (history). */
export interface WireReportSummaryEntry {
  date: string
  completed: number
  total: number
  finalized: boolean
}

// ---------------------------------------------------------------------------
// Domain types — camelCase, what the UI consumes
// ---------------------------------------------------------------------------

/** Authenticated account as the UI sees it. */
export interface AuthUser {
  id: number
  email: string
  name: string
  role: WireRole
  language: WireLanguage
  phone: string
  timezone: string
}

/** Result of a successful login/registration: token + account. */
export interface AuthSession {
  token: string
  user: AuthUser
}

/** Credentials for creating an account. */
export interface RegisterInput {
  email: string
  password: string
  name: string
  role: WireRole
}

/** Caregiver linked to a profile (domain view of CaregiverSummary). */
export interface CaregiverContact {
  id: number
  name: string
  email: string
  phone: string
  relationship: string
}

/** Doctor contact stored on a profile (domain view of DoctorContactOut). */
export interface DoctorContact {
  id: number
  name: string
  specialty: string
  clinic: string
  email: string
  phone: string
}

/** Elderly profile with its embedded contacts (domain view of ElderlyProfileOut). */
export interface ElderlyProfileDetail {
  id: number
  name: string
  email: string
  language: WireLanguage
  timezone: string
  age: number | null
  phone: string
  address: string
  notes: string
  caregivers: CaregiverContact[]
  doctors: DoctorContact[]
  createdAt: string
}

/** Input for creating the caller's own elderly profile. */
export interface ProfileCreateInput {
  name?: string
  age?: number
  phone?: string
  address?: string
  notes?: string
}

/** Input for updating an elderly profile (PUT). `age: null` → omitted (D6). */
export interface ProfileUpdateInput {
  name?: string
  /** `null`/absent means "leave unchanged" — never converted to 0. */
  age?: number | null
  phone?: string
  address?: string
  notes?: string
  /** Owner (elderly) only — never sent for caregiver accounts. */
  timezone?: string
}

export type ScheduleFrequency = 'monthly' | 'weekly'

/** Recurring appointment schedule (domain view of ScheduleOut). */
export interface ScheduleDetail {
  id: number
  elderlyProfileId: number
  frequency: ScheduleFrequency
  /** Day of the month for monthly appointments (1–28 kept safe). */
  dayOfMonth: number
  time: string
  reason: string
  createdAt: string
}

/** Input for creating or updating a recurring schedule. */
export interface ScheduleInput {
  frequency: ScheduleFrequency
  dayOfMonth: number
  time: string
  reason: string
}

/** Input for adding a doctor contact to a profile (append-only). */
export interface DoctorCreateInput {
  name: string
  specialty: string
  clinic: string
  email: string
  phone: string
}

/** Input for linking an existing caregiver account to a profile by email. */
export interface CaregiverLinkInput {
  caregiverEmail: string
  relationship: string
}

/** Completion of one task on one date (domain view of CompletionOut). */
export interface TaskCompletionDetail {
  id: number
  taskId: number
  /** Local-date label (YYYY-MM-DD) the completion belongs to. */
  completedDate: string
  /** UTC instant (the naive-UTC backend value normalized with `Z`). */
  reportedAt: string
  /**
   * `self_reported` | `verified`. This stage only ever renders
   * `self_reported` — nothing may claim independent verification.
   */
  verificationStatus: 'self_reported' | 'verified'
}

/** One task of a day's checklist (domain view of TaskOut). */
export interface ChecklistTask {
  id: number
  elderlyProfileId: number
  title: string
  timeLabel: string
  notes: string
  minutes: number
  active: boolean
  completed: boolean
  completion: TaskCompletionDetail | null
}

/** One day's checklist (domain view of ChecklistOut). */
export interface Checklist {
  /** Elderly person's local date (YYYY-MM-DD) — trust this, never the browser clock. */
  date: string
  tasks: ChecklistTask[]
  completedCount: number
  activeCount: number
}

/** Input for creating a task. `minutes` is always sent explicitly (M6). */
export interface TaskCreateInput {
  title: string
  timeLabel: string
  notes: string
  /** Minutes from midnight — sent alongside `time_label` so the server never recomputes. */
  minutes: number
}

/** Input for updating a task. `minutes` is always sent alongside `time_label`. */
export interface TaskUpdateInput {
  title: string
  timeLabel: string
  notes: string
  /** Minutes from midnight — sent alongside `time_label` so the server never recomputes. */
  minutes: number
}

/** Result of a complete/undo action (domain view of CompletionActionOut). */
export interface CompletionActionResult {
  taskId: number
  /** Elder's local date the action applied to (YYYY-MM-DD). */
  date: string
  completed: boolean
  completion: TaskCompletionDetail | null
  created: boolean
  undone: boolean
}

// ---------------------------------------------------------------------------
// Daily report domain types (Phase 3 Stage 3)
// ---------------------------------------------------------------------------

/**
 * Verification state of one report row. The backend currently only ever
 * produces `self_reported` and `not_reported` — `verified` exists in the
 * contract but is never claimed by this UI unless the server sends it.
 */
export type ReportRowStatus = 'self_reported' | 'verified' | 'not_reported'

/** One task's line in a day's report (domain view of ReportRowOut). */
export interface ReportRow {
  taskId: number
  title: string
  timeLabel: string
  notes: string
  status: ReportRowStatus
  /** UTC instant (naive-UTC backend value normalized with `Z`) or null. */
  reportedAt: string | null
  reportedBy: string | null
  reportedByUserId: number | null
}

/** Server-computed report counts — always rendered exactly as received. */
export interface ReportCounts {
  total: number
  completed: number
  missing: number
  selfReported: number
  verified: number
}

/** A correction recorded against a report (domain view of ReportAmendmentOut). */
export interface ReportAmendment {
  id: number
  /** Elderly person's local date the amendment belongs to (YYYY-MM-DD). */
  reportDate: string
  reason: string
  recordedBy: string | null
  /** UTC instant normalized with `Z`. */
  createdAt: string
}

/**
 * One day's report snapshot (domain view of ReportOut).
 *
 * `finalized === true` means the backend froze this snapshot: it is an
 * immutable historical record (insert-only — no update/delete path exists).
 */
export interface DailyReport {
  /** Elderly person's local date (YYYY-MM-DD). */
  date: string
  /** IANA timezone the date was resolved in. */
  timezone: string
  /** UTC instant normalized with `Z`. */
  generatedAt: string
  summary: ReportCounts
  /** Backend-ordered rows (minutes, then id) — never re-sorted client-side. */
  rows: ReportRow[]
  finalized: boolean
  /** UTC instant normalized with `Z`, or null while provisional. */
  finalizedAt: string | null
  finalizedBy: string | null
  schemaVersion: number | null
  contentHash: string | null
  amendments: ReportAmendment[]
}

/** One entry of the historical reports list (domain view of ReportSummaryOut). */
export interface ReportSummaryEntry {
  date: string
  completed: number
  total: number
  finalized: boolean
}
