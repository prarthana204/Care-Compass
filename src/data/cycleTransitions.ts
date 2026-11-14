import type { CycleStage } from './types'

/**
 * Allowed stage transitions for the recurring-appointment agent.
 *
 * The agent's rules (Phase 1 spec):
 *  - Day 1: remind the caregiver and prepare the email draft.
 *  - Day 3: if still unrecorded, ask the elderly person Yes / No.
 *  - Yes  -> send the prepared request (a request is NEVER a confirmation).
 *  - No   -> send nothing, inform the caregiver.
 *  - No answer from the elderly person -> inform the caregiver, question stays open.
 *  - Track the request; only a doctor reply confirms the visit.
 *  - No reply from the doctor -> stays "awaiting reply", family is nudged.
 *
 * Everything not listed here is an invalid transition and must be ignored.
 */
export const VALID_TRANSITIONS: Record<CycleStage, readonly CycleStage[]> = {
  day1Reminder: ['day3Question', 'bookedDirectly'],
  day3Question: ['requestSent', 'requestDeclined', 'elderlyNoResponse', 'bookedDirectly'],
  elderlyNoResponse: ['day3Question', 'requestSent', 'requestDeclined', 'bookedDirectly'],
  requestDeclined: ['day3Question', 'bookedDirectly'],
  requestSent: ['awaitingDoctorReply', 'confirmed'],
  awaitingDoctorReply: ['confirmed'],
  confirmed: ['day1Reminder'],
  bookedDirectly: ['day1Reminder'],
}

/** Every stage the machine can be in — used to keep the table above exhaustive. */
export const ALL_CYCLE_STAGES: readonly CycleStage[] = [
  'day1Reminder',
  'day3Question',
  'elderlyNoResponse',
  'requestDeclined',
  'requestSent',
  'awaitingDoctorReply',
  'confirmed',
  'bookedDirectly',
]

/** True when moving from `from` to `to` is allowed (self-transition handled by callers). */
export function isValidTransition(from: CycleStage, to: CycleStage): boolean {
  return VALID_TRANSITIONS[from].includes(to)
}
