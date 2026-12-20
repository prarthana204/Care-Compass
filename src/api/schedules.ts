/**
 * Recurring-schedule API calls (Phase 3 Stage 1).
 *
 * Contracts (backend/app/routes/appointments.py — `elderly_profile_id`
 * is a query parameter on the collection endpoints):
 *   GET  /api/v1/appointments/schedules?elderly_profile_id={id} → 200 ScheduleOut[]
 *   POST /api/v1/appointments/schedules?elderly_profile_id={id} → 201 ScheduleOut
 *        (404 unknown profile, 403 not authorized)
 *   PUT  /api/v1/appointments/schedules/{scheduleId}            → 200 ScheduleOut
 *        (404 unknown schedule, 403 not authorized)
 *
 * The UI keeps a single schedule (D5): create only when the profile has
 * none, otherwise update the first schedule the API returns.
 */

import { request } from './client'
import { toSchedule, toScheduleCreateBody, toScheduleList, toScheduleUpdateBody } from './mappers'
import type { ScheduleDetail, ScheduleInput, WireSchedule } from './types'

/** All recurring schedules stored for an accessible profile. */
export async function fetchSchedules(profileId: number): Promise<ScheduleDetail[]> {
  const wires = await request<WireSchedule[]>('/api/v1/appointments/schedules', {
    query: { elderly_profile_id: profileId },
  })
  return toScheduleList(wires)
}

/** Create the first recurring schedule for a profile. */
export async function createSchedule(
  profileId: number,
  input: ScheduleInput,
): Promise<ScheduleDetail> {
  const wire = await request<WireSchedule>('/api/v1/appointments/schedules', {
    method: 'POST',
    query: { elderly_profile_id: profileId },
    body: toScheduleCreateBody(input),
  })
  return toSchedule(wire)
}

/** Update an existing recurring schedule (all provided fields). */
export async function updateSchedule(
  scheduleId: number,
  input: ScheduleInput,
): Promise<ScheduleDetail> {
  const wire = await request<WireSchedule>(`/api/v1/appointments/schedules/${scheduleId}`, {
    method: 'PUT',
    body: toScheduleUpdateBody(input),
  })
  return toSchedule(wire)
}
