/**
 * Centralized API client (Phase 3 Stage 0).
 *
 * One place that knows how to talk to the Care Compass backend:
 * base URL from `VITE_API_BASE_URL` (src/config/env.ts), JSON bodies,
 * the JWT Bearer token, a request timeout, and normalized `ApiError`
 * failures for every status the backend uses (401/403/404/409/422/500)
 * as well as network/availability failures.
 *
 * A single global hook handles expired/invalid JWTs: any *authenticated*
 * request that comes back 401 invokes the registered handler, which
 * clears the session and lets the route guard send the user to /login.
 * Login itself is unauthenticated, so a wrong password (401) never
 * triggers the global handler.
 */

import { API_BASE_URL } from '../config/env'
import { ApiError, networkError, parseErrorBody } from './errors'

export { ApiError }

/** localStorage key for the JWT. Documented in PHASE3_STAGE0_REPORT.md. */
const TOKEN_KEY = 'care-token'

/** Default per-request timeout. */
const TIMEOUT_MS = 10_000

// ---------------------------------------------------------------------------
// Token storage
// ---------------------------------------------------------------------------

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY)
  } catch {
    return null // storage unavailable (private mode / disabled)
  }
}

export function setStoredToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token)
  } catch {
    /* ignore — the session then simply does not survive a reload */
  }
}

export function clearStoredToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Global 401 (expired/invalid JWT) handling
// ---------------------------------------------------------------------------

type UnauthorizedHandler = () => void

let unauthorizedHandler: UnauthorizedHandler | null = null

/** Registered by AuthProvider; called when a token-authenticated request 401s. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler
}

// ---------------------------------------------------------------------------
// request()
// ---------------------------------------------------------------------------

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface RequestOptions {
  method?: HttpMethod
  /** Plain object serialized as JSON (a string is sent as-is). */
  body?: unknown
  /** Query parameters; `undefined` and `''` values are omitted. */
  query?: Record<string, string | number | undefined>
  /** Attach the stored Bearer token (default: true). */
  auth?: boolean
  /** Per-request timeout override in milliseconds. */
  timeoutMs?: number
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = new URL(`${API_BASE_URL}${path}`)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === '') continue
      url.searchParams.set(key, String(value))
    }
  }
  return url.toString()
}

/**
 * Perform a JSON API request and return the parsed body.
 *
 * @throws {ApiError} for every failure mode (transport, 4xx, 5xx).
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, auth = true, timeoutMs = TIMEOUT_MS } = options

  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = auth ? getStoredToken() : null
  const attachedAuth = token !== null
  if (attachedAuth) headers.Authorization = `Bearer ${token}`

  const payload =
    body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
  if (payload !== undefined) headers['Content-Type'] = 'application/json'

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: payload,
      signal: controller.signal,
    })
  } catch {
    // fetch rejected: offline, DNS, connection refused, CORS, or timeout.
    throw networkError(
      controller.signal.aborted
        ? 'The request timed out — the backend did not answer in time.'
        : undefined,
    )
  } finally {
    clearTimeout(timer)
  }

  const text = await response.text()
  let parsed: unknown = null
  if (text !== '') {
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = null // non-JSON body (e.g. a proxy error page)
    }
  }

  if (!response.ok) {
    const error = parseErrorBody(response.status, parsed)
    // Expired/invalid JWT on an authenticated request → global handling.
    if (response.status === 401 && attachedAuth) unauthorizedHandler?.()
    throw error
  }

  return parsed as T
}
