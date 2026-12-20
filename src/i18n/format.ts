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
