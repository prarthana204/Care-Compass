import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ApiError, describeApiError } from '../../api/errors'
import { useAuth } from '../../auth/AuthContext'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { useLanguage } from '../../i18n/LanguageContext'
import type { TranslationKey } from '../../i18n/translations'
import { AuthScreen } from './AuthScreen'

/** 401 here means wrong credentials, not an expired session. */
function loginErrorText(error: unknown, t: (key: TranslationKey) => string): string {
  if (error instanceof ApiError && error.status === 401) return t('auth.errInvalid')
  return describeApiError(error, t)
}

export function LoginPage() {
  const { t } = useLanguage()
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  // Where an unauthenticated visitor was heading before being bounced here.
  const from = (location.state as { from?: string } | null)?.from ?? '/profiles'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setFormError(null)
    setFieldErrors({})
    try {
      await login(email, password)
      navigate(from, { replace: true })
    } catch (error: unknown) {
      setFormError(loginErrorText(error, t))
      if (error instanceof ApiError) setFieldErrors(error.fieldErrors)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthScreen
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSubtitle')}
      footer={
        <>
          {t('auth.noAccount')}{' '}
          <Link to="/register" className="font-bold text-primary hover:text-primary-dark">
            {t('auth.toRegister')}
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {formError && <Banner tone="danger">{formError}</Banner>}
        <TextField
          id="login-email"
          name="email"
          label={t('auth.fldEmail')}
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onValueChange={setEmail}
          error={fieldErrors.email}
        />
        <TextField
          id="login-password"
          name="password"
          label={t('auth.fldPassword')}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onValueChange={setPassword}
          error={fieldErrors.password}
        />
        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? t('common.loading') : t('auth.signIn')}
        </Button>
      </form>
    </AuthScreen>
  )
}
