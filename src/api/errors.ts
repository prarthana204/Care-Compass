/**
 * API error normalization (Phase 3 Stage 0).
 *
 * The backend uses two error body shapes:
 *   - 401 / 403 / 404 / 409 / 500 → `{"detail": "<string>"}`
 *   - 422 (FastAPI validation)     → `{"detail": [{"loc", "msg", "type"}, …]}`
 * plus transport-level failures (server down, DNS, CORS, timeout) that
 * never produce a JSON body at all.
 *
 * `ApiError` collapses all of them into one shape the UI can render:
 * a numeric `status` (0 = network failure), a human-readable `detail`,
 * per-field messages for 422, and an `isNetworkError` flag.
 */

import type { TranslationKey } from '../i18n/translations'

/** One entry of the FastAPI 422 `detail` array. */
export interface ValidationErrorItem {
  loc: (string | number)[]
  msg: string
  type: string
}

export interface ApiErrorInit {
  status: number
  detail: string
  fieldErrors?: Record<string, string>
  isNetworkError?: boolean
}

export class ApiError extends Error {
  /** HTTP status; 0 for network/timeout failures. */
  readonly status: number
  /** Normalized human-readable message (backend `detail` when present). */
  readonly detail: string
  /** 422 field messages keyed by the last `loc` segment (e.g. `password`). */
  readonly fieldErrors: Record<string, string>
  /** True when the backend could not be reached at all. */
  readonly isNetworkError: boolean

  constructor(init: ApiErrorInit) {
    super(init.detail)
    this.name = 'ApiError'
    this.status = init.status
    this.detail = init.detail
    this.fieldErrors = init.fieldErrors ?? {}
    this.isNetworkError = init.isNetworkError ?? false
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fallbackDetail(status: number): string {
  if (status === 0) return 'The backend could not be reached.'
  if (status === 401) return 'Not authenticated'
  if (status === 403) return 'Not allowed'
  if (status === 404) return 'Not found'
  if (status === 409) return 'Conflicting request'
  if (status === 422) return 'Invalid request'
  return `Request failed (HTTP ${status})`
}

/**
 * Build an ApiError from an HTTP status and the parsed body (or null when
 * the body was missing / not JSON).
 */
export function parseErrorBody(status: number, body: unknown): ApiError {
  let detail = ''
  const fieldErrors: Record<string, string> = {}

  if (isRecord(body)) {
    const raw: unknown = body.detail
    if (typeof raw === 'string') {
      detail = raw
    } else if (Array.isArray(raw)) {
      const messages: string[] = []
      for (const item of raw as unknown[]) {
        if (!isRecord(item) || typeof item.msg !== 'string') continue
        messages.push(item.msg)
        const loc: unknown = item.loc
        if (Array.isArray(loc)) {
          // `["body", "password"]` → field key "password"
          const segments = [...loc].reverse()
          const key = segments.find((segment) => typeof segment === 'string')
          if (typeof key === 'string' && !(key in fieldErrors)) {
            fieldErrors[key] = item.msg
          }
        }
      }
      detail = messages.join(' ')
    }
  }

  if (detail === '') detail = fallbackDetail(status)
  return new ApiError({ status, detail, fieldErrors })
}

/** Build the ApiError for a transport failure (offline, DNS, timeout, CORS). */
export function networkError(detail = 'The backend could not be reached.'): ApiError {
  return new ApiError({ status: 0, detail, isNetworkError: true })
}

type Translate = (key: TranslationKey) => string

/**
 * Localized, user-facing text for an unknown thrown value.
 *
 * Common statuses map to translated copy; anything else falls back to the
 * backend's own `detail` (English) and finally to a generic message.
 * Pages may pre-map statuses that need page-specific wording (e.g. a 401
 * during login means "incorrect credentials", not "session expired").
 */
export function describeApiError(error: unknown, t: Translate): string {
  if (error instanceof ApiError) {
    if (error.isNetworkError || error.status === 0) return t('api.errNetwork')
    if (error.status === 401) return t('api.errUnauthorized')
    if (error.status === 403) return t('api.errForbidden')
    if (error.status === 404) return t('api.errNotFound')
    if (error.status === 409) return t('api.errConflict')
    if (error.status === 422) return t('api.errValidation')
    if (error.status >= 500) return t('api.errUnexpected')
    if (error.detail !== '') return error.detail
  }
  return t('api.errUnexpected')
}
