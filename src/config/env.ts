/**
 * Environment-based configuration for the frontend.
 *
 * The backend base URL comes from the Vite variable `VITE_API_BASE_URL`
 * (see `.env.development` for the committed local default, or `.env.local`
 * for a machine-specific override — `.env.local` is git-ignored).
 *
 * No secret is ever read here: the only credential in the app is the
 * per-user JWT returned by the backend at login, which lives in the API
 * client, not in the bundle.
 */

/** Trimmed value as provided by Vite, or '' when unset/blank. */
const configured = (import.meta.env.VITE_API_BASE_URL ?? '').trim()

/**
 * Base URL of the Care Compass backend, without a trailing slash.
 *
 * - Configured via `VITE_API_BASE_URL` (e.g. `http://127.0.0.1:8000`
 *   or `http://192.168.1.20:8000` on a LAN device) — no port is a
 *   fixed assumption.
 * - Falls back to the documented local development server when the
 *   variable is not set (e.g. production builds without the env file).
 */
export const API_BASE_URL: string =
  configured !== '' ? configured.replace(/\/+$/, '') : 'http://127.0.0.1:8000'
