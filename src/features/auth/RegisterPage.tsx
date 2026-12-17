import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, describeApiError } from '../../api/errors'
import type { WireRole } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { SelectField, TextField } from '../../components/ui/Field'
import { useLanguage } from '../../i18n/LanguageContext'
import type { TranslationKey } from '../../i18n/translations'
import { useToast } from '../../state/ToastProvider'
import { AuthScreen } from './AuthScreen'

/** 409 here means the email is already registered. */
function registerErrorText(error: unknown, t: (key: TranslationKey) => string): string {
  if (error instanceof ApiError && error.status === 409) return t('auth.errEmailTaken')
  return describeApiError(error, t)
}

export function RegisterPage() {
  const { t } = useLanguage()
  const { register } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<WireRole>('elderly')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setFormError(null)
    setFieldErrors({})
    try {
      // Signs in automatically after registration (register returns no token).
      await register({ email, password, name: name.trim(), role })
      notify(t('auth.registeredToast'))
      navigate('/profiles', { replace: true })
    } catch (error: unknown) {
      setFormError(registerErrorText(error, t))
      if (error instanceof ApiError) setFieldErrors(error.fieldErrors)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthScreen
      title={t('auth.registerTitle')}
      subtitle={t('auth.registerSubtitle')}
      footer={
        <>
          {t('auth.haveAccount')}{' '}
          <Link to="/login" className="font-bold text-primary hover:text-primary-dark">
            {t('auth.toLogin')}
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {formError && <Banner tone="danger">{formError}</Banner>}
        <TextField
          id="register-name"
          name="name"
          label={t('auth.fldName')}
          autoComplete="name"
          required
          value={name}
          onValueChange={setName}
          error={fieldErrors.name}
        />
        <TextField
          id="register-email"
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
          id="register-password"
          name="password"
          label={t('auth.fldPassword')}
          type="password"
          autoComplete="new-password"
          hint={t('auth.passwordHint')}
          required
          value={password}
          onValueChange={setPassword}
          error={fieldErrors.password}
        />
        <SelectField
          id="register-role"
          label={t('auth.fldRole')}
          value={role}
          onValueChange={(value) => setRole(value as WireRole)}
          hint={t('auth.roleHint')}
          required
          options={[
            { value: 'elderly', label: t('auth.roleElderly') },
            { value: 'caregiver', label: t('auth.roleCaregiver') },
          ]}
          error={fieldErrors.role}
        />
        {/* The account's initial language follows the current UI language
            and is attached by AuthContext.register(). */}
        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? t('common.loading') : t('auth.signUp')}
        </Button>
      </form>
    </AuthScreen>
  )
}
