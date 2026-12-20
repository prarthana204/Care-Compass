import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatChecklistDate, isFutureDate, localDateInTimeZone } from './format.ts'

test('localDateInTimeZone resolves the calendar day in the given timezone', () => {
  const now = new Date('2026-12-20T20:00:00Z')
  // IST is UTC+5:30 — already 21 December there.
  assert.equal(localDateInTimeZone('Asia/Kolkata', now), '2026-12-21')
  assert.equal(localDateInTimeZone('UTC', now), '2026-12-20')
  // New York (UTC-5 in December): 04:00Z is still 23:00 on the 19th there.
  assert.equal(
    localDateInTimeZone('America/New_York', new Date('2026-12-20T04:00:00Z')),
    '2026-12-19',
  )
})

test('localDateInTimeZone falls back to a valid date for an unknown timezone', () => {
  const day = localDateInTimeZone('Not/AZone', new Date('2026-12-20T20:00:00Z'))
  assert.match(day, /^\d{4}-\d{2}-\d{2}$/)
})

test('isFutureDate blocks dates after today and allows today and the past', () => {
  assert.equal(isFutureDate('2026-12-21', '2026-12-20'), true)
  assert.equal(isFutureDate('2026-12-20', '2026-12-20'), false)
  assert.equal(isFutureDate('2026-12-19', '2026-12-20'), false)
  // Zero-padded YYYY-MM-DD compares correctly across month/year bounds.
  assert.equal(isFutureDate('2027-01-01', '2026-12-31'), true)
})

test('formatChecklistDate renders a long local date without timezone math', () => {
  const text = formatChecklistDate('2026-12-20', 'en')
  assert.match(text, /December/)
  assert.match(text, /2026/)
  assert.equal(formatChecklistDate('not-a-date', 'en'), 'not-a-date')
})
