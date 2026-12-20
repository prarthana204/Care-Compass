/**
 * Doctor-contact duplicate prevention (Phase 3 Stage 1, D1).
 *
 * The backend doctor endpoint is intentionally append-only (no dedupe
 * server-side), so the frontend normalizes the stored fields and compares
 * them before creating a record. Two contacts are "the same" when every
 * stored field matches after normalization — a contact with a different
 * phone or clinic is a genuinely different record and is still allowed.
 *
 * Pure module: no fetch, no localStorage — safe for unit tests.
 */

import type { DoctorContact, DoctorCreateInput } from './types'

/** Trim, collapse inner whitespace and casefold for comparison. */
function normalize(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase()
}

function sameField(a: string, b: string): boolean {
  return normalize(a) === normalize(b)
}

/** True when `candidate` matches an existing doctor on every stored field. */
export function isDuplicateDoctor(
  existing: readonly DoctorContact[],
  candidate: DoctorCreateInput,
): boolean {
  return existing.some(
    (doctor) =>
      sameField(doctor.name, candidate.name) &&
      sameField(doctor.specialty, candidate.specialty) &&
      sameField(doctor.clinic, candidate.clinic) &&
      sameField(doctor.email, candidate.email) &&
      sameField(doctor.phone, candidate.phone),
  )
}
