/**
 * Authentication API calls (Phase 3 Stage 0).
 *
 * Contracts (backend/app/routes/auth.py):
 *   POST /api/v1/auth/register → 201 UserPublic (409 on duplicate email)
 *   POST /api/v1/auth/login    → 200 {access_token, token_type, user} (401 on bad credentials)
 *   GET  /api/v1/auth/me       → 200 UserPublic (401 on missing/expired token)
 */

import { request } from './client'
import { toAuthUser, toRegisterBody } from './mappers'
import type { AuthSession, AuthUser, RegisterInput, WireRegisterRequest, WireTokenResponse, WireUser } from './types'

/** Exchange credentials for a Bearer token + account. 401 on bad credentials. */
export async function loginRequest(email: string, password: string): Promise<AuthSession> {
  const data = await request<WireTokenResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: false,
  })
  return { token: data.access_token, user: toAuthUser(data.user) }
}

/** Create an account (409 if the email already exists). */
export async function registerRequest(
  input: RegisterInput,
  language: AuthUser['language'],
): Promise<AuthUser> {
  const body: WireRegisterRequest = toRegisterBody(input, language)
  const wire = await request<WireUser>('/api/v1/auth/register', {
    method: 'POST',
    body,
    auth: false,
  })
  return toAuthUser(wire)
}

/**
 * Register and immediately sign in.
 * The backend's register endpoint returns no token, so login follows.
 */
export async function registerSession(
  input: RegisterInput,
  language: AuthUser['language'],
): Promise<AuthSession> {
  await registerRequest(input, language)
  return loginRequest(input.email, input.password)
}

/** Session bootstrap: resolve the stored token to the current account (401 if invalid). */
export async function fetchMe(): Promise<AuthUser> {
  const wire = await request<WireUser>('/api/v1/auth/me')
  return toAuthUser(wire)
}
