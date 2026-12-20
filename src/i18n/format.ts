import type { LanguageCode } from '../data/types'

/**
 * Format a backend date label (YYYY-MM-DD) as a long local date.
 *
 * The value is a *calendar date*, not an instant: it is parsed at local
 * midnight so no timezone math is ever applied to it (Stage 2, Q5 — the
 * date itself was already resolved in the elderly person's timezone by
 * the backend).
 */
export function formatChecklistDate(isoDate: string, lang: LanguageCode): string {
  try {
    return new Intl.DateTimeFormat(lang, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${isoDate}T00:00:00`))
  } catch {
    return isoDate
  }
}

/**
 * The calendar date (YYYY-MM-DD) of `now` as seen in the given IANA
 * timezone — the report date picker's default and its "no future dates"
 * `max` value (Stage 3, decision 10/11).
 *
 * `en-CA` formats as YYYY-MM-DD. An unknown timezone falls back to the
 * runtime's local day rather than throwing.
 */
export function localDateInTimeZone(tz: string, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now)
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now)
  }
}

/**
 * True when `day` is after `today` (both YYYY-MM-DD calendar dates).
 * Lexicographic comparison is exact for zero-padded dates — used to block
 * future report dates in the picker and to hide the finalize action
 * (Stage 3 decision 11).
 */
export function isFutureDate(day: string, today: string): boolean {
  return day > today
}
