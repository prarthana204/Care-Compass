import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALL_CYCLE_STAGES, VALID_TRANSITIONS, isValidTransition } from './cycleTransitions.ts'

test('every stage is covered by the transition table', () => {
  assert.deepEqual(Object.keys(VALID_TRANSITIONS).sort(), [...ALL_CYCLE_STAGES].sort())
})

test('every listed target is a known stage', () => {
  const known = new Set<string>(ALL_CYCLE_STAGES)
  for (const [from, targets] of Object.entries(VALID_TRANSITIONS)) {
    for (const to of targets) {
      assert.ok(known.has(to), `${from} -> ${to} targets an unknown stage`)
    }
  }
})

test('Day 1 can only move to the Day 3 question or a direct booking', () => {
  assert.ok(isValidTransition('day1Reminder', 'day3Question'))
  assert.ok(isValidTransition('day1Reminder', 'bookedDirectly'))
  assert.ok(!isValidTransition('day1Reminder', 'requestSent'), 'must not send without asking')
  assert.ok(!isValidTransition('day1Reminder', 'confirmed'), 'must not confirm on Day 1')
  assert.ok(!isValidTransition('day1Reminder', 'awaitingDoctorReply'))
})

test('Day 3 question: Yes sends, No sends nothing, no answer stays open', () => {
  assert.ok(isValidTransition('day3Question', 'requestSent'))
  assert.ok(isValidTransition('day3Question', 'requestDeclined'))
  assert.ok(isValidTransition('day3Question', 'elderlyNoResponse'))
  assert.ok(!isValidTransition('day3Question', 'confirmed'), 'a Yes is only a request')
  assert.ok(!isValidTransition('day3Question', 'day1Reminder'), 'cannot restart mid-question')
})

test('a request can never become confirmed without the doctor replying', () => {
  assert.ok(isValidTransition('requestSent', 'awaitingDoctorReply'))
  assert.ok(isValidTransition('awaitingDoctorReply', 'confirmed'))
  assert.ok(isValidTransition('requestSent', 'confirmed'), 'the simulated reply path confirms')
  assert.ok(!isValidTransition('day1Reminder', 'confirmed'))
  assert.ok(!isValidTransition('elderlyNoResponse', 'confirmed'))
  assert.ok(!isValidTransition('requestDeclined', 'confirmed'), 'a declined request never confirms')
})

test('a declined request sends nothing and only allows re-asking or a direct booking', () => {
  assert.deepEqual([...VALID_TRANSITIONS.requestDeclined].sort(), ['bookedDirectly', 'day3Question'])
})

test('only a confirmed or completed cycle can start the next cycle', () => {
  assert.ok(isValidTransition('confirmed', 'day1Reminder'))
  assert.ok(isValidTransition('bookedDirectly', 'day1Reminder'))
  assert.ok(!isValidTransition('awaitingDoctorReply', 'day1Reminder'), 'must not abandon an open request')
  assert.ok(!isValidTransition('requestSent', 'day1Reminder'))
  assert.ok(!isValidTransition('day3Question', 'day1Reminder'))
  assert.ok(!isValidTransition('elderlyNoResponse', 'day1Reminder'))
  assert.ok(!isValidTransition('requestDeclined', 'day1Reminder'))
})

test('an unanswered question can be re-asked or answered later', () => {
  assert.ok(isValidTransition('elderlyNoResponse', 'day3Question'))
  assert.ok(isValidTransition('elderlyNoResponse', 'requestSent'))
  assert.ok(isValidTransition('elderlyNoResponse', 'requestDeclined'))
  assert.ok(isValidTransition('elderlyNoResponse', 'bookedDirectly'))
  assert.ok(!isValidTransition('elderlyNoResponse', 'awaitingDoctorReply'), 'nothing was sent yet')
})

test('no stage can loop back to itself (callers treat self-transition as a no-op)', () => {
  for (const stage of ALL_CYCLE_STAGES) {
    assert.equal(isValidTransition(stage, stage), false, `${stage} should not self-transition`)
  }
})

test('the doctor-reply shortcut only works from request stages', () => {
  assert.ok(isValidTransition('requestSent', 'confirmed'))
  assert.ok(isValidTransition('awaitingDoctorReply', 'confirmed'))
  for (const stage of ALL_CYCLE_STAGES) {
    if (stage === 'requestSent' || stage === 'awaitingDoctorReply') continue
    assert.ok(
      !isValidTransition(stage, 'confirmed'),
      `${stage} must not jump straight to confirmed`,
    )
  }
})
