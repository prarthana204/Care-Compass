import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { HeartHandshake, LoaderCircle } from 'lucide-react'
import { useAuth } from './AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { APP_NAME } from '../config/app'

/**
 * Route guards (Phase 3 Stage 0).
 *
 * - `RequireAuth`        → wraps every application screen; anonymous users
 *                          are redirected to /login (remembering where they
 *                          were headed so login can send them back).
 * - `RedirectIfAuthenticated` → wraps /login and /register; signed-in
 *                          users are sent to /profiles.
 * Both show a neutral full-page loading state while the session is being
 * restored from the stored token (GET /auth/me).
 */

function FullPageLoading() {
  const { t } = useLanguage()
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-4"
      role="status"
      aria-live="polite"
    >
      <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-white">
        <HeartHandshake className="size-8" aria-hidden="true" />
      </span>
      <p className="flex items-center gap-2.5 text-[1.1rem] font-bold text-muted">
        <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
        {t('common.loading')}
      </p>
      <p className="sr-only">{APP_NAME}</p>
    </div>
  )
}

export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <FullPageLoading />
  if (status === 'anonymous') {
    const from = location.pathname + location.search
    return <Navigate to="/login" replace state={{ from }} />
  }
  return <Outlet />
}

export function RedirectIfAuthenticated() {
  const { status } = useAuth()

  if (status === 'loading') return <FullPageLoading />
  if (status === 'authenticated') return <Navigate to="/profiles" replace />
  return <Outlet />
}
