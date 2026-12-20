/**
 * Daily-routine task API calls (Phase 3 Stage 2).
 *
 * Contracts (backend/app/routes/routines.py — verified in
 * PHASE3_STAGE2_INSPECTION.md §2):
 *   GET    /api/v1/routines/tasks?elderly_profile_id={id}        → 200 ChecklistOut
 *          (`day` is omitted on purpose: the backend resolves the elderly
 *           person's local date — never the browser's — and echoes it back
 *           as `date`)
 *   POST   /api/v1/routines/tasks?elderly_profile_id={id}        → 201 TaskOut
 *          (`elderly_profile_id` is a QUERY parameter, not in the body)
 *   PATCH  /api/v1/routines/tasks/{taskId}                       → 200 TaskOut
 *   DELETE /api/v1/routines/tasks/{taskId}                       → 200 {detail}
 *   POST   /api/v1/routines/tasks/{taskId}/completions           → 201 first time,
 *                                                                  200 idempotent repeat
 *   DELETE /api/v1/routines/tasks/{taskId}/completions           → 200 CompletionActionOut
 *
 * Errors: 401 (no/invalid token), 403 (not owner/linked caregiver),
 * 404 (unknown profile/task), 422 (validation — `title`, `time_label`,
 * `minutes` field keys) — all normalized by `errors.ts`.
 *
 * Daily report contracts (Phase 3 Stage 3, verified in
 * PHASE3_STAGE3_INSPECTION.md §2):
 *   GET  /api/v1/routines/reports?elderly_profile_id={id}[&start&end]
 *        → 200 ReportSummaryOut[] (history; default range = elder-local
 *          last 30 days, newest first, days with activity or snapshots)
 *   GET  /api/v1/routines/reports/{day}?elderly_profile_id={id}
 *        → 200 ReportOut (never 404s — an empty provisional day is valid)
 *   POST /api/v1/routines/reports/finalize?elderly_profile_id={id}&day={day}
 *        → 201 ReportOut | 409 already finalized | 422 future date
 *
 * The caller must always pass the selected profile id from
 * `SetupDataContext` — never a hardcoded id (Stage 1 rule).
 */

import { request } from './client'
import {
  toChecklist,
  toCompletionAction,
  toReport,
  toReportSummaryEntry,
  toTask,
  toTaskCreateBody,
  toTaskUpdateBody,
} from './mappers'
import type {
  Checklist,
  ChecklistTask,
  CompletionActionResult,
  DailyReport,
  ReportSummaryEntry,
  TaskCreateInput,
  TaskUpdateInput,
  WireChecklist,
  WireCompletionAction,
  WireReport,
  WireReportSummaryEntry,
  WireTask,
} from './types'

/** The selected profile's current-day checklist (backend resolves the date). */
export async function fetchChecklist(profileId: number): Promise<Checklist> {
  const wire = await request<WireChecklist>('/api/v1/routines/tasks', {
    query: { elderly_profile_id: profileId },
  })
  return toChecklist(wire)
}

/** Create an active recurring task on a profile's checklist. */
export async function createTask(
  profileId: number,
  input: TaskCreateInput,
): Promise<ChecklistTask> {
  const wire = await request<WireTask>('/api/v1/routines/tasks', {
    method: 'POST',
    query: { elderly_profile_id: profileId },
    body: toTaskCreateBody(input),
  })
  return toTask(wire)
}

/** Update a task's title/time/notes (partial by contract; we send all fields). */
export async function updateTask(
  taskId: number,
  input: TaskUpdateInput,
): Promise<ChecklistTask> {
  const wire = await request<WireTask>(`/api/v1/routines/tasks/${taskId}`, {
    method: 'PATCH',
    body: toTaskUpdateBody(input),
  })
  return toTask(wire)
}

/** Hard-delete a task (its completion records cascade with it). */
export async function deleteTask(taskId: number): Promise<void> {
  await request<{ detail: string }>(`/api/v1/routines/tasks/${taskId}`, {
    method: 'DELETE',
  })
}

/**
 * Mark a task complete for the elder's local day (self-reported).
 * Idempotent: the backend answers 201 when it created the record and
 * 200 with `created: false` when one already existed.
 */
export async function completeTask(
  taskId: number,
): Promise<CompletionActionResult> {
  const wire = await request<WireCompletionAction>(
    `/api/v1/routines/tasks/${taskId}/completions`,
    { method: 'POST' },
  )
  return toCompletionAction(wire)
}

/** Undo a completion for the elder's local day (`undone: false` if absent). */
export async function undoCompletion(
  taskId: number,
): Promise<CompletionActionResult> {
  const wire = await request<WireCompletionAction>(
    `/api/v1/routines/tasks/${taskId}/completions`,
    { method: 'DELETE' },
  )
  return toCompletionAction(wire)
}

/**
 * Report history for a profile — newest first. With no range the backend
 * uses its own default (elder-local today back 30 days) and only returns
 * days with completions or report snapshots.
 */
export async function fetchReportSummaries(
  profileId: number,
): Promise<ReportSummaryEntry[]> {
  const wire = await request<WireReportSummaryEntry[]>('/api/v1/routines/reports', {
    query: { elderly_profile_id: profileId },
  })
  return wire.map(toReportSummaryEntry)
}

/**
 * One day's report. The backend never 404s here: a day without activity
 * comes back as a valid provisional report with empty `rows`. `day` is a
 * calendar date (YYYY-MM-DD) in the elderly person's timezone.
 */
export async function fetchReport(profileId: number, day: string): Promise<DailyReport> {
  const wire = await request<WireReport>(`/api/v1/routines/reports/${day}`, {
    query: { elderly_profile_id: profileId },
  })
  return toReport(wire)
}

/**
 * Freeze a provisional report into an immutable snapshot (POST …/finalize).
 * The explicit `day` lets the user finalize any past date, not only today.
 * 409 = already finalized (never overwrite), 422 = future date — both
 * surface through the normalized `ApiError`.
 */
export async function finalizeReport(profileId: number, day: string): Promise<DailyReport> {
  const wire = await request<WireReport>('/api/v1/routines/reports/finalize', {
    method: 'POST',
    query: { elderly_profile_id: profileId, day },
  })
  return toReport(wire)
}
