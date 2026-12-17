/**
 * Elderly profile API calls (Phase 3 Stage 0 — discovery only).
 *
 * Contracts (backend/app/routes/profiles.py):
 *   GET  /api/v1/profiles             → 200 ElderlyProfileOut[]
 *        (own profile for elderly users, linked profiles for caregivers,
 *         [] when there are none; 401 unauthenticated)
 *   GET  /api/v1/profiles/elderly/{id} → 200 ElderlyProfileOut (403/404)
 *   POST /api/v1/profiles/elderly     → 201 ElderlyProfileOut (elderly role only,
 *        409 if the account already has a profile)
 *
 * Profile *editing* (PUT), schedules, doctors and caregiver linking belong
 * to later stages and are intentionally not wrapped here yet.
 */

import { request } from './client'
import { toProfile, toProfileCreateBody, toProfileList } from './mappers'
import type {
  ElderlyProfileDetail,
  ProfileCreateInput,
  WireElderlyProfile,
} from './types'

/** All elderly profiles accessible to the signed-in account. */
export async function fetchProfiles(): Promise<ElderlyProfileDetail[]> {
  const wires = await request<WireElderlyProfile[]>('/api/v1/profiles')
  return toProfileList(wires)
}

/** One profile by id (owner or linked caregiver). */
export async function fetchProfile(profileId: number): Promise<ElderlyProfileDetail> {
  const wire = await request<WireElderlyProfile>(`/api/v1/profiles/elderly/${profileId}`)
  return toProfile(wire)
}

/** Create the signed-in elderly user's own profile (elderly role only). */
export async function createOwnProfile(
  input: ProfileCreateInput,
): Promise<ElderlyProfileDetail> {
  const wire = await request<WireElderlyProfile>('/api/v1/profiles/elderly', {
    method: 'POST',
    body: toProfileCreateBody(input),
  })
  return toProfile(wire)
}
