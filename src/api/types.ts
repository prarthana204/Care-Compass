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
