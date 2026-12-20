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
  DoctorContact,
  DoctorCreateInput,
  ElderlyProfileDetail,
  ProfileCreateInput,
  ProfileUpdateInput,
  ScheduleDetail,
  ScheduleFrequency,
  ScheduleInput,
  WireAddCaregiverRequest,
  WireCaregiverSummary,
  WireDoctorContact,
  WireDoctorCreateRequest,
  WireElderlyProfile,
  WireLanguage,
  WireProfileCreateRequest,
  WireProfileUpdateRequest,
  WireRegisterRequest,
  WireRole,
  WireSchedule,
  WireScheduleCreateRequest,
  WireScheduleUpdateRequest,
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
