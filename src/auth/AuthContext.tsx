import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { fetchMe, loginRequest, registerSession } from '../api/auth'
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../api/client'
import { ApiError } from '../api/errors'
import type { AuthSession, AuthUser, RegisterInput } from '../api/types'
import { useLanguage } from '../i18n/LanguageContext'
import { useToast } from '../state/ToastProvider'

/**
 * Authentication state for the whole app (Phase 3 Stage 0).
 *
 * - `loading`   → restoring the session from the stored JWT (GET /auth/me)
 * - `anonymous` → no valid session; protected routes redirect to /login
 * - `authenticated` → `user` is the current account
 *
 * The JWT lives in localStorage (`care-token`) so a browser refresh keeps
 * the session; an invalid/expired token fails the /me bootstrap and is
 * cleared. Global 401 handling: any authenticated API request that 401s
 * calls the registered handler below, which ends the session and (if the
 * user was actually signed in) shows a "session expired" toast.
 */
type AuthStatus = 'loading' | 'anonymous' | 'authenticated'

interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  /** POST /auth/login; throws ApiError (401 = wrong credentials). */
  login: (email: string, password: string) => Promise<void>
  /** POST /auth/register then automatic login; throws ApiError (409 = email taken). */
  register: (input: RegisterInput) => Promise<void>
  /** Clear the local session (no backend call — tokens are stateless). */
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function applySession(session: AuthSession): AuthSession {
  setStoredToken(session.token)
  return session
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // No stored token → straight to 'anonymous' (no loading flash); a stored
  // token starts at 'loading' until GET /auth/me resolves.
  const [status, setStatus] = useState<AuthStatus>(() =>
    getStoredToken() === null ? 'anonymous' : 'loading',
  )
  const [user, setUser] = useState<AuthUser | null>(null)
  const { notify } = useToast()
  const { t, lang } = useLanguage()
  /** True once a real session existed, so a stale stored token on a fresh
   *  visit does not produce a misleading "session expired" toast. */
  const wasAuthenticatedRef = useRef(false)

  // --- Session bootstrap: stored token → GET /api/v1/auth/me ---------------
  useEffect(() => {
    if (getStoredToken() === null) return
    let cancelled = false
    fetchMe()
      .then((me) => {
        if (cancelled) return
        setUser(me)
        setStatus('authenticated')
        wasAuthenticatedRef.current = true
      })
      .catch((error: unknown) => {
        if (cancelled) return
        // 401/403 → the token is worthless, drop it. Other failures
        // (backend briefly down) keep the token so a later reload can
        // still restore the session; the user simply signs in again.
        if (!(error instanceof ApiError) || error.status === 401 || error.status === 403) {
          clearStoredToken()
        }
        setUser(null)
        setStatus('anonymous')
      })
    return () => {
      cancelled = true
    }
  }, [])

  // --- Global handling of expired/invalid JWT tokens -----------------------
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearStoredToken()
      setUser(null)
      setStatus('anonymous')
      if (wasAuthenticatedRef.current) {
        wasAuthenticatedRef.current = false
        notify(t('auth.sessionExpired'))
      }
    })
    return () => setUnauthorizedHandler(null)
  }, [notify, t])

  const login = useCallback(async (email: string, password: string) => {
    const session = applySession(await loginRequest(email, password))
    setUser(session.user)
    setStatus('authenticated')
    wasAuthenticatedRef.current = true
  }, [])

  const register = useCallback(
    async (input: RegisterInput) => {
      // The register endpoint returns no token → register then sign in,
      // using the UI language as the account's initial language.
      const session = applySession(await registerSession(input, lang))
      setUser(session.user)
      setStatus('authenticated')
      wasAuthenticatedRef.current = true
    },
    [lang],
  )

  const logout = useCallback(() => {
    clearStoredToken()
    setUser(null)
    setStatus('anonymous')
    wasAuthenticatedRef.current = false
    notify(t('auth.signedOutToast'))
  }, [notify, t])

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, login, register, logout }),
    [status, user, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// oxlint-disable-next-line react/only-export-components -- context hook belongs with its provider
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
