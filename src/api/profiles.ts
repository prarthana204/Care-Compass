/**
 * Elderly profile API calls (Phase 3 Stage 0 discovery + Stage 1 editing).
 *
 * Contracts (backend/app/routes/profiles.py):
 *   GET    /api/v1/profiles             → 200 ElderlyProfileOut[]
 *          (own profile for elderly users, linked profiles for caregivers,
 *           [] when there are none; 401 unauthenticated)
 *   GET    /api/v1/profiles/elderly/{id} → 200 ElderlyProfileOut (403/404)
 *   POST   /api/v1/profiles/elderly     → 201 ElderlyProfileOut (elderly role only,
 *          409 if the account already has a profile)
 *   PUT    /api/v1/profiles/elderly/{id} → 200 ElderlyProfileOut
 *          (422 field errors: name/age/phone/address/notes/timezone)
 *   POST   /api/v1/profiles/elderly/{id}/caregivers → 201 {detail}
 *          (404 unknown email, 409 already linked; returns a message, not
 *           the caregiver — refetch the profile afterwards)
 *   POST   /api/v1/profiles/elderly/{id}/doctors → 201 DoctorContactOut
 *          (append-only; dedupe happens client-side in api/dedupe.ts)
 */

import { request } from './client'
import {
  toCaregiverLinkBody,
  toDoctor,
  toDoctorCreateBody,
  toProfile,
  toProfileCreateBody,
  toProfileList,
  toProfileUpdateBody,
} from './mappers'
import type {
  CaregiverLinkInput,
  DoctorContact,
  DoctorCreateInput,
  ElderlyProfileDetail,
  ProfileCreateInput,
  ProfileUpdateInput,
  WireDoctorContact,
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

/** Update an elderly profile (owner or linked caregiver). 422 → field errors. */
export async function updateProfile(
  profileId: number,
  input: ProfileUpdateInput,
): Promise<ElderlyProfileDetail> {
  const wire = await request<WireElderlyProfile>(`/api/v1/profiles/elderly/${profileId}`, {
    method: 'PUT',
    body: toProfileUpdateBody(input),
  })
  return toProfile(wire)
}

/**
 * Link an existing caregiver account to a profile by email (owner only).
 * Resolves with the backend's confirmation message; the caregiver record
 * itself must be read back with a profile refetch.
 */
export async function linkCaregiver(
  profileId: number,
  input: CaregiverLinkInput,
): Promise<string> {
  const wire = await request<{ detail: string }>(
    `/api/v1/profiles/elderly/${profileId}/caregivers`,
    { method: 'POST', body: toCaregiverLinkBody(input) },
  )
  return wire.detail
}

/** Append a doctor contact to a profile (no server-side dedupe — see api/dedupe.ts). */
export async function addDoctor(
  profileId: number,
  input: DoctorCreateInput,
): Promise<DoctorContact> {
  const wire = await request<WireDoctorContact>(
    `/api/v1/profiles/elderly/${profileId}/doctors`,
    { method: 'POST', body: toDoctorCreateBody(input) },
  )
  return toDoctor(wire)
}
