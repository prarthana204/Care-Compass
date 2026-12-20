import { useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { createOwnProfile } from '../../api/profiles'
import { ApiError, describeApiError } from '../../api/errors'
import type { ElderlyProfileDetail } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useSetupData } from '../../state/SetupDataContext'
import { Badge } from '../../components/ui/Badge'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { Card, CardText, CardTitle, PageHeader } from '../../components/ui/Card'
import { DetailRow, TextField } from '../../components/ui/Field'
import { useLanguage } from '../../i18n/LanguageContext'
import { LANGUAGE_NAMES } from '../../i18n/translations'
import { useToast } from '../../state/ToastProvider'

/**
 * Profile discovery + selection (Phase 3 Stage 0 + Stage 1).
 *
 * Reads `GET /api/v1/profiles` through `SetupDataContext` (one shared
 * fetch for the whole app) — never assumes a profile id:
 * - elderly users see their own profile (with a small create form when
 *   the account does not have one yet); their own profile is used
 *   automatically,
 * - caregivers see every profile linked to their account and choose
 *   which one the app should use via the explicit "Select profile"
 *   action (multi-profile requirement — no silent first-row pick),
 * - a caregiver with no links gets a clear empty state.
 */

function ProfileCard({
  profile,
  isOwn,
  selected,
  onSelect,
}: {
  profile: ElderlyProfileDetail
  isOwn: boolean
  selected: boolean
  onSelect?: () => void
}) {
  const { t } = useLanguage()
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle>{profile.name}</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          {!isOwn && selected && <Badge tone="success">{t('profiles.selected')}</Badge>}
          <Badge tone={isOwn ? 'info' : 'neutral'}>
            {isOwn ? t('profiles.badgeOwn') : t('profiles.badgeLinked')}
          </Badge>
        </div>
      </div>

      <dl className="mt-3">
        <DetailRow label={t('profiles.fldEmail')} value={profile.email} />
        <DetailRow label={t('profiles.fldAge')} value={profile.age ?? '—'} />
        <DetailRow label={t('profiles.fldPhone')} value={profile.phone || '—'} />
        <DetailRow label={t('profiles.fldAddress')} value={profile.address || '—'} />
        <DetailRow label={t('profiles.timezone')} value={profile.timezone} />
        <DetailRow label={t('profiles.language')} value={LANGUAGE_NAMES[profile.language]} />
      </dl>

      <section className="mt-4" aria-labelledby={`caregivers-${profile.id}`}>
        <h3
          id={`caregivers-${profile.id}`}
          className="text-[1.15rem] font-extrabold text-ink"
        >
          {t('profiles.sectionCaregivers')}
        </h3>
        {profile.caregivers.length === 0 ? (
          <p className="mt-1 text-[1.05rem] text-muted">{t('profiles.none')}</p>
        ) : (
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {profile.caregivers.map((caregiver) => (
              <li key={caregiver.id} className="text-[1.05rem] text-ink">
                <span className="font-bold">{caregiver.name}</span>
                {caregiver.relationship !== '' && (
                  <span className="text-muted"> ({caregiver.relationship})</span>
                )}
                {caregiver.email !== '' && (
                  <span className="text-muted"> — {caregiver.email}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-4" aria-labelledby={`doctors-${profile.id}`}>
        <h3 id={`doctors-${profile.id}`} className="text-[1.15rem] font-extrabold text-ink">
          {t('profiles.sectionDoctors')}
        </h3>
        {profile.doctors.length === 0 ? (
          <p className="mt-1 text-[1.05rem] text-muted">{t('profiles.none')}</p>
        ) : (
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {profile.doctors.map((doctor) => (
              <li key={doctor.id} className="text-[1.05rem] text-ink">
                <span className="font-bold">{doctor.name}</span>
                {doctor.specialty !== '' && (
                  <span className="text-muted"> — {doctor.specialty}</span>
                )}
                {doctor.clinic !== '' && <span className="text-muted">, {doctor.clinic}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Explicit selection for caregivers with linked profiles. */}
      {!isOwn && !selected && onSelect && (
        <div className="mt-4">
          <Button variant="primary" size="md" onClick={onSelect}>
            {t('profiles.select')}
          </Button>
        </div>
      )}
    </Card>
  )
}

function CreateProfileCard({ onDone }: { onDone: () => void }) {
  const { t } = useLanguage()
  const { user } = useAuth()
  const { notify } = useToast()

  const [name, setName] = useState(user?.name ?? '')
  const [age, setAge] = useState('')
  const [phone, setPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()

    // Optional age: when given, it must be a whole number 0–130 (the
    // backend enforces the same rule; this is a friendly first check).
    const trimmedAge = age.trim()
    const ageValue = trimmedAge === '' ? undefined : Number(trimmedAge)
    if (
      ageValue !== undefined &&
      (!Number.isInteger(ageValue) || ageValue < 0 || ageValue > 130)
    ) {
      setFieldErrors({ age: t('profiles.errAge') })
      setFormError(null)
      return
    }

    setSubmitting(true)
    setFormError(null)
    setFieldErrors({})
    try {
      await createOwnProfile({
        name: name.trim() === '' ? undefined : name.trim(),
        age: ageValue,
        phone: phone.trim() === '' ? undefined : phone.trim(),
      })
      notify(t('profiles.createdToast'))
      onDone()
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 409) {
        // The profile already exists (created elsewhere) — show the real one.
        onDone()
      } else {
        setFormError(describeApiError(error, t))
        if (error instanceof ApiError) setFieldErrors(error.fieldErrors)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card>
      <CardTitle>{t('profiles.createTitle')}</CardTitle>
      <CardText className="mt-1.5">{t('profiles.createDesc')}</CardText>
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
        {formError && <Banner tone="danger">{formError}</Banner>}
        <TextField
          id="profile-name"
          name="name"
          label={t('auth.fldName')}
          autoComplete="name"
          required
          value={name}
          onValueChange={setName}
          error={fieldErrors.name}
        />
        <TextField
          id="profile-age"
          name="age"
          label={t('profiles.fldAge')}
          type="number"
          inputMode="numeric"
          placeholder="78"
          value={age}
          onValueChange={setAge}
          error={fieldErrors.age}
        />
        <TextField
          id="profile-phone"
          name="phone"
          label={t('profiles.fldPhone')}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onValueChange={setPhone}
          error={fieldErrors.phone}
        />
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? t('common.loading') : t('profiles.createSubmit')}
        </Button>
      </form>
    </Card>
  )
}

export function ProfilesPage() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const { notify } = useToast()
  const { status, loadError, profiles, selectedProfileId, reload, selectProfile } =
    useSetupData()
  const isElderly = user?.role === 'elderly'
  const loading = status === 'idle' || status === 'loading'

  function handleSelect(profile: ElderlyProfileDetail) {
    selectProfile(profile.id)
    notify(t('profiles.selectedToast', { name: profile.name }))
  }

  return (
    <div>
      <PageHeader
        title={t('profiles.title')}
        subtitle={isElderly ? t('profiles.subtitleElderly') : t('profiles.subtitleCaregiver')}
      />

      {loading && (
        <p
          className="flex items-center gap-2.5 text-[1.1rem] font-bold text-muted"
          role="status"
          aria-live="polite"
        >
          <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
          {t('common.loading')}
        </p>
      )}

      {!loading && status === 'error' && (
        <Banner tone="danger" title={t('profiles.loadErrorTitle')}>
          <p>{describeApiError(loadError, t)}</p>
          <Button variant="secondary" className="mt-3" onClick={reload}>
            {t('common.retry')}
          </Button>
        </Banner>
      )}

      {!loading && status === 'ready' && (
        <div className="flex flex-col gap-6">
          {profiles.length === 0 ? (
            isElderly ? (
              <CreateProfileCard onDone={reload} />
            ) : (
              <Banner tone="info" title={t('profiles.emptyCaregiverTitle')}>
                {t('profiles.emptyCaregiver')}
              </Banner>
            )
          ) : (
            <>
              {!isElderly && selectedProfileId === null && (
                <Banner tone="info">{t('profiles.selectHint')}</Banner>
              )}
              {profiles.map((profile) => (
                <ProfileCard
                  key={profile.id}
                  profile={profile}
                  isOwn={isElderly}
                  selected={selectedProfileId === profile.id}
                  onSelect={isElderly ? undefined : () => handleSelect(profile)}
                />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}
