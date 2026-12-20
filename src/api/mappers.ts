/**
 * Wire → domain mappers (Phase 3 Stage 0).
 *
 * Pure converters between the backend's snake_case JSON and the
 * camelCase domain objects the UI uses. All casing conversion happens
 * here — no page ever reads a snake_case field.
 */

import type {
  AuthUser,
  CaregiverContact,
  CaregiverLinkInput,
  Checklist,
  ChecklistTask,
  CompletionActionResult,
  DailyReport,
  DoctorContact,
  DoctorCreateInput,
  ElderlyProfileDetail,
  ProfileCreateInput,
  ProfileUpdateInput,
  ReportAmendment,
  ReportCounts,
  ReportRow,
  ReportRowStatus,
  ReportSummaryEntry,
  ScheduleDetail,
  ScheduleFrequency,
  ScheduleInput,
  TaskCompletionDetail,
  TaskCreateInput,
  TaskUpdateInput,
  WireAddCaregiverRequest,
  WireCaregiverSummary,
  WireChecklist,
  WireCompletion,
  WireCompletionAction,
  WireDoctorContact,
  WireDoctorCreateRequest,
  WireElderlyProfile,
  WireLanguage,
  WireProfileCreateRequest,
  WireProfileUpdateRequest,
  WireRegisterRequest,
  WireReport,
  WireReportAmendment,
  WireReportCounts,
  WireReportRow,
  WireReportSummaryEntry,
  WireRole,
  WireSchedule,
  WireScheduleCreateRequest,
  WireScheduleUpdateRequest,
  WireTask,
  WireTaskCreateRequest,
  WireTaskUpdateRequest,
  WireUser,
} from './types'

/** Narrow the backend's free-form `language` string to a supported code. */
export function toLanguage(value: string): WireLanguage {
  return value === 'hi' || value === 'bn' ? value : 'en'
}

/** Narrow the backend's `role` string (contract: 'elderly' | 'caregiver'). */
export function toRole(value: string): WireRole {
  return value === 'caregiver' ? 'caregiver' : 'elderly'
}

export function toAuthUser(wire: WireUser): AuthUser {
  return {
    id: wire.id,
    email: wire.email,
    name: wire.name,
    role: toRole(wire.role),
    language: toLanguage(wire.language),
    phone: wire.phone,
    timezone: wire.timezone,
  }
}

export function toCaregiver(wire: WireCaregiverSummary): CaregiverContact {
  return {
    id: wire.id,
    name: wire.name,
    email: wire.email,
    phone: wire.phone,
    relationship: wire.relationship,
  }
}

export function toDoctor(wire: WireDoctorContact): DoctorContact {
  return {
    id: wire.id,
    name: wire.name,
    specialty: wire.specialty,
    clinic: wire.clinic,
    email: wire.email,
    phone: wire.phone,
  }
}

export function toProfile(wire: WireElderlyProfile): ElderlyProfileDetail {
  return {
    id: wire.id,
    name: wire.name,
    email: wire.email,
    language: toLanguage(wire.language),
    timezone: wire.timezone,
    age: wire.age,
    phone: wire.phone,
    address: wire.address,
    notes: wire.notes,
    caregivers: wire.caregivers.map(toCaregiver),
    doctors: wire.doctors.map(toDoctor),
    createdAt: wire.created_at,
  }
}

export function toProfileList(wires: WireElderlyProfile[]): ElderlyProfileDetail[] {
  return wires.map(toProfile)
}

/** Domain profile-creation input → wire body (snake_case where needed). */
export function toProfileCreateBody(input: ProfileCreateInput): WireProfileCreateRequest {
  const body: WireProfileCreateRequest = {}
  if (input.name !== undefined) body.name = input.name
  if (input.age !== undefined) body.age = input.age
  if (input.phone !== undefined) body.phone = input.phone
  if (input.address !== undefined) body.address = input.address
  if (input.notes !== undefined) body.notes = input.notes
  return body
}

/** Domain registration input → wire body. `language` is added by the caller. */
export function toRegisterBody(
  input: { email: string; password: string; name: string; role: WireRole },
  language: WireLanguage,
): WireRegisterRequest {
  return {
    email: input.email,
    password: input.password,
    name: input.name,
    role: input.role,
    language,
  }
}

/**
 * Domain profile-update input → wire body (Stage 1).
 * Only fields the caller actually set are sent; an empty age (`null`) is
 * omitted entirely so it can never be misread as 0 (D6).
 */
export function toProfileUpdateBody(input: ProfileUpdateInput): WireProfileUpdateRequest {
  const body: WireProfileUpdateRequest = {}
  if (input.name !== undefined) body.name = input.name
  if (input.age !== undefined && input.age !== null) body.age = input.age
  if (input.phone !== undefined) body.phone = input.phone
  if (input.address !== undefined) body.address = input.address
  if (input.notes !== undefined) body.notes = input.notes
  if (input.timezone !== undefined) body.timezone = input.timezone
  return body
}

/** Narrow the backend's free-form `frequency` string to a supported value. */
export function toScheduleFrequency(value: string): ScheduleFrequency {
  return value === 'weekly' ? 'weekly' : 'monthly'
}

export function toSchedule(wire: WireSchedule): ScheduleDetail {
  return {
    id: wire.id,
    elderlyProfileId: wire.elderly_profile_id,
    frequency: toScheduleFrequency(wire.frequency),
    dayOfMonth: wire.day_of_month,
    time: wire.time,
    reason: wire.reason,
    createdAt: wire.created_at,
  }
}

export function toScheduleList(wires: WireSchedule[]): ScheduleDetail[] {
  return wires.map(toSchedule)
}

/** Domain schedule input → wire create body (snake_case). */
export function toScheduleCreateBody(input: ScheduleInput): WireScheduleCreateRequest {
  return {
    frequency: input.frequency,
    day_of_month: input.dayOfMonth,
    time: input.time,
    reason: input.reason,
  }
}

/** Domain schedule input → wire update body (snake_case). */
export function toScheduleUpdateBody(input: ScheduleInput): WireScheduleUpdateRequest {
  return toScheduleCreateBody(input)
}

/** Domain doctor input → wire create body (snake_case). */
export function toDoctorCreateBody(input: DoctorCreateInput): WireDoctorCreateRequest {
  return {
    name: input.name,
    specialty: input.specialty,
    clinic: input.clinic,
    email: input.email,
    phone: input.phone,
  }
}

/** Domain caregiver-link input → wire body (snake_case). */
export function toCaregiverLinkBody(input: CaregiverLinkInput): WireAddCaregiverRequest {
  return {
    caregiver_email: input.caregiverEmail,
    relationship: input.relationship,
  }
}

// ---------------------------------------------------------------------------
// Daily-routine tasks (Phase 3 Stage 2)
// ---------------------------------------------------------------------------

/**
 * Normalize a backend naive-UTC instant (`2026-12-20T10:30:00`) to a real
 * UTC instant (`…Z`) so browsers outside UTC display the correct time (M5).
 * Values that already carry an offset are left untouched.
 */
export function toUtcInstant(iso: string): string {
  if (iso === '') return iso
  if (iso.endsWith('Z') || iso.endsWith('z')) return iso
  // Offset forms: +05:30 / -0800 at the end of the string.
  if (/[+-]\d{2}:?\d{2}$/.test(iso)) return iso
  return `${iso}Z`
}

export function toCompletion(wire: WireCompletion): TaskCompletionDetail {
  return {
    id: wire.id,
    taskId: wire.task_id,
    completedDate: wire.completed_date,
    reportedAt: toUtcInstant(wire.reported_at),
    verificationStatus: wire.verification_status === 'verified' ? 'verified' : 'self_reported',
  }
}

export function toTask(wire: WireTask): ChecklistTask {
  return {
    id: wire.id,
    elderlyProfileId: wire.elderly_profile_id,
    title: wire.title,
    timeLabel: wire.time_label,
    notes: wire.notes,
    minutes: wire.minutes,
    active: wire.active,
    completed: wire.completed,
    completion: wire.completion !== null ? toCompletion(wire.completion) : null,
  }
}

export function toChecklist(wire: WireChecklist): Checklist {
  return {
    date: wire.date,
    tasks: wire.tasks.map(toTask),
    completedCount: wire.completed_count,
    activeCount: wire.active_count,
  }
}

export function toCompletionAction(wire: WireCompletionAction): CompletionActionResult {
  return {
    taskId: wire.task_id,
    date: wire.date,
    completed: wire.completed,
    completion: wire.completion !== null ? toCompletion(wire.completion) : null,
    created: wire.created,
    undone: wire.undone,
  }
}

/**
 * Domain task-create input → wire body. `active` is always `true`: tasks are
 * removed with DELETE (never deactivated — an inactive task is invisible to
 * every endpoint, M8).
 */
export function toTaskCreateBody(input: TaskCreateInput): WireTaskCreateRequest {
  return {
    title: input.title,
    time_label: input.timeLabel,
    notes: input.notes,
    minutes: input.minutes,
    active: true,
  }
}

/**
 * Domain task-update input → wire body. `minutes` is always sent alongside
 * `time_label` so the server never recomputes it with its own (different)
 * parsing rules (M6). `active` is never sent (M8).
 */
export function toTaskUpdateBody(input: TaskUpdateInput): WireTaskUpdateRequest {
  return {
    title: input.title,
    time_label: input.timeLabel,
    notes: input.notes,
    minutes: input.minutes,
  }
}

/**
 * Stable client-side ordering mirroring the backend's
 * `ORDER BY minutes, id` — used after local list patches so a freshly
 * created task lands exactly where a refetch would put it.
 */
export function sortChecklistTasks(tasks: ChecklistTask[]): ChecklistTask[] {
  return [...tasks].sort((a, b) => a.minutes - b.minutes || a.id - b.id)
}

// ---------------------------------------------------------------------------
// Daily reports (Phase 3 Stage 3)
// ---------------------------------------------------------------------------

/**
 * Narrow the backend's free-form row status to the three contract values.
 *
 * Anything that is not explicitly `not_reported` or `verified` is treated
 * as a completion and rendered honestly as `self_reported` — a value the
 * backend does not produce may never be shown as independently verified.
 */
export function toReportStatus(value: string): ReportRowStatus {
  if (value === 'not_reported') return 'not_reported'
  if (value === 'verified') return 'verified'
  return 'self_reported'
}

export function toReportRow(wire: WireReportRow): ReportRow {
  return {
    taskId: wire.task_id,
    title: wire.title,
    timeLabel: wire.time_label,
    notes: wire.notes,
    status: toReportStatus(wire.status),
    reportedAt: wire.reported_at !== null ? toUtcInstant(wire.reported_at) : null,
    reportedBy: wire.reported_by,
    reportedByUserId: wire.reported_by_user_id,
  }
}

export function toReportAmendment(wire: WireReportAmendment): ReportAmendment {
  return {
    id: wire.id,
    reportDate: wire.report_date,
    reason: wire.reason,
    recordedBy: wire.recorded_by,
    createdAt: toUtcInstant(wire.created_at),
  }
}

/**
 * Full report snapshot (GET /reports/{day} and POST /reports/finalize).
 * Row order comes from the backend (minutes, id) and is preserved as-is;
 * summary counts are taken from the server, never recomputed here.
 */
export function toReport(wire: WireReport): DailyReport {
  return {
    date: wire.date,
    timezone: wire.timezone,
    generatedAt: toUtcInstant(wire.generated_at),
    summary: toReportCounts(wire.summary),
    rows: wire.rows.map(toReportRow),
    finalized: wire.finalized,
    finalizedAt: wire.finalized_at !== null ? toUtcInstant(wire.finalized_at) : null,
    finalizedBy: wire.finalized_by,
    schemaVersion: wire.schema_version,
    contentHash: wire.content_hash,
    amendments: wire.amendments.map(toReportAmendment),
  }
}

function toReportCounts(wire: WireReportCounts): ReportCounts {
  return {
    total: wire.total,
    completed: wire.completed,
    missing: wire.missing,
    selfReported: wire.self_reported,
    verified: wire.verified,
  }
}

/** One entry of the report history list (GET /reports). */
export function toReportSummaryEntry(wire: WireReportSummaryEntry): ReportSummaryEntry {
  return {
    date: wire.date,
    completed: wire.completed,
    total: wire.total,
    finalized: wire.finalized,
  }
}
