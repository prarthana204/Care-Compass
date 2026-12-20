import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useAuth } from '../../auth/AuthContext'
import { useSetupData } from '../../state/SetupDataContext'
import { useToast } from '../../state/ToastProvider'
import { ApiError, describeApiError } from '../../api/errors'
import { isDuplicateDoctor } from '../../api/dedupe'
import { addDoctor, linkCaregiver, updateProfile } from '../../api/profiles'
import { createSchedule, updateSchedule } from '../../api/schedules'
import type {
  DoctorCreateInput,
  ElderlyProfileDetail,
  ScheduleDetail,
  ScheduleFrequency,
} from '../../api/types'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { buttonStyles } from '../../components/ui/buttonStyles'
import { Card, PageHeader } from '../../components/ui/Card'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Field'
import { LoadingRow } from '../../components/ui/LoadingRow'

/**
 * Booking setup, Phase 3 Stage 1 — real API data with four independent
 * save actions (profile / schedule / doctor / caregiver link):
 *
 * - Profile  → PUT /api/v1/profiles/elderly/{id}
 *              (age left empty is omitted, never sent as 0 — D6; the
 *               timezone field is owner-only and never sent for
 *               caregiver accounts — D3)
 * - Schedule → POST when the profile has none, otherwise PUT the first
 *              schedule the API returns; repeated saves never create a
 *              second schedule (D5)
 * - Doctor   → POST with a client-side duplicate check first (D1)
 * - Caregiver→ POST link-by-email, owner only; the backend answers with a
 *              message, so the profile is refetched to show the new link
 *              (D2)
 *
 * Every block saves on its own, maps 422 field errors to its inputs and
 * reports its own failures honestly — one failed block never pretends the
 * whole setup was saved.
 */

function focusFirstInvalid() {
  document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}

interface SetupFormProps {
  profile: ElderlyProfileDetail
  schedules: ScheduleDetail[]
  /** True for the elderly owner of the profile (timezone + linking rules). */
  isOwner: boolean
  /** Refetch profiles + schedules after a successful block save. */
  onSaved: () => void
}

function SetupForm({ profile, schedules, isOwner, onSaved }: SetupFormProps) {
  const { t } = useLanguage()
  const { notify } = useToast()

  // --- profile block --------------------------------------------------------
  const [name, setName] = useState(profile.name)
  const [age, setAge] = useState(profile.age === null ? '' : String(profile.age))
  const [phone, setPhone] = useState(profile.phone)
  const [address, setAddress] = useState(profile.address)
  const [notes, setNotes] = useState(profile.notes)
  const [timezone, setTimezone] = useState(profile.timezone)
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({})
  const [profileFormError, setProfileFormError] = useState<string | null>(null)
  const [savingProfile, setSavingProfile] = useState(false)

  // --- schedule block (single schedule, D5) --------------------------------
  const existingSchedule = schedules[0] ?? null
  const [frequency, setFrequency] = useState<ScheduleFrequency>(
    existingSchedule?.frequency ?? 'monthly',
  )
  const [dayOfMonth, setDayOfMonth] = useState(String(existingSchedule?.dayOfMonth ?? 5))
  const [time, setTime] = useState(existingSchedule?.time ?? '10:30')
  const [reason, setReason] = useState(existingSchedule?.reason ?? '')
  const [scheduleErrors, setScheduleErrors] = useState<Record<string, string>>({})
  const [scheduleFormError, setScheduleFormError] = useState<string | null>(null)
  const [savingSchedule, setSavingSchedule] = useState(false)

  // --- doctor block (append-only, client-side dedupe, D1) ------------------
  const [doctorName, setDoctorName] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [clinic, setClinic] = useState('')
  const [doctorEmail, setDoctorEmail] = useState('')
  const [doctorPhone, setDoctorPhone] = useState('')
  const [doctorErrors, setDoctorErrors] = useState<Record<string, string>>({})
  const [doctorFormError, setDoctorFormError] = useState<string | null>(null)
  const [savingDoctor, setSavingDoctor] = useState(false)

  // --- caregiver link block (owner only, D2) -------------------------------
  const [linkEmail, setLinkEmail] = useState('')
  const [linkRelationship, setLinkRelationship] = useState('')
  const [linkErrors, setLinkErrors] = useState<Record<string, string>>({})
  const [linkFormError, setLinkFormError] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)

  async function handleProfileSave(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!name.trim()) nextErrors.name = t('ap.errName')
    const trimmedAge = age.trim()
    if (trimmedAge !== '') {
      const ageValue = Number(trimmedAge)
      if (!Number.isInteger(ageValue) || ageValue < 0 || ageValue > 130) {
        nextErrors.age = t('profiles.errAge')
      }
    }
    if (isOwner && timezone.trim() === '') nextErrors.timezone = t('ap.errTimezone')
    setProfileErrors(nextErrors)
    setProfileFormError(null)
    if (Object.keys(nextErrors).length > 0) {
      focusFirstInvalid()
      return
    }

    setSavingProfile(true)
    try {
      await updateProfile(profile.id, {
        name: name.trim(),
        // Empty age is omitted entirely — never converted to 0 (D6).
        age: trimmedAge === '' ? null : Number(trimmedAge),
        phone: phone.trim(),
        address: address.trim(),
        notes: notes.trim(),
        // Timezone is owner-only; caregivers never send it (D3).
        ...(isOwner ? { timezone: timezone.trim() } : {}),
      })
      notify(t('ap.toastProfileSaved'))
      onSaved()
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 422) {
        const fieldErrors = { ...error.fieldErrors }
        if ('name' in fieldErrors) fieldErrors.name = t('ap.errName')
        if ('age' in fieldErrors) fieldErrors.age = t('profiles.errAge')
        if ('timezone' in fieldErrors) fieldErrors.timezone = t('ap.errTimezone')
        setProfileErrors(fieldErrors)
        focusFirstInvalid()
      } else {
        setProfileFormError(describeApiError(error, t))
      }
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleScheduleSave(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (time.trim() === '') nextErrors.time = t('ap.errScheduleTime')
    setScheduleErrors(nextErrors)
    setScheduleFormError(null)
    if (Object.keys(nextErrors).length > 0) {
      focusFirstInvalid()
      return
    }

    const input = {
      frequency,
      dayOfMonth: Math.min(28, Math.max(1, Number(dayOfMonth) || 1)),
      time: time.trim(),
      reason: reason.trim(),
    }

    setSavingSchedule(true)
    try {
      if (existingSchedule !== null) {
        await updateSchedule(existingSchedule.id, input)
        notify(t('ap.toastScheduleUpdated'))
      } else {
        await createSchedule(profile.id, input)
        notify(t('ap.toastScheduleCreated'))
      }
      onSaved()
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 422) {
        const fieldErrors = { ...error.fieldErrors }
        if ('time' in fieldErrors) fieldErrors.time = t('ap.errScheduleTime')
        setScheduleErrors(fieldErrors)
        focusFirstInvalid()
      } else {
        setScheduleFormError(describeApiError(error, t))
      }
    } finally {
      setSavingSchedule(false)
    }
  }

  async function handleDoctorSave(event: FormEvent) {
    event.preventDefault()
    if (!doctorName.trim()) {
      setDoctorErrors({ name: t('ap.errDoctorName') })
      setDoctorFormError(null)
      focusFirstInvalid()
      return
    }

    const candidate: DoctorCreateInput = {
      name: doctorName.trim(),
      specialty: specialty.trim(),
      clinic: clinic.trim(),
      email: doctorEmail.trim(),
      phone: doctorPhone.trim(),
    }

    // Duplicate prevention happens before any request (D1) — the backend
    // endpoint stays append-only.
    if (isDuplicateDoctor(profile.doctors, candidate)) {
      notify(t('ap.toastDoctorExists'))
      return
    }

    setSavingDoctor(true)
    setDoctorErrors({})
    setDoctorFormError(null)
    try {
      await addDoctor(profile.id, candidate)
      notify(t('ap.toastDoctorSaved'))
      setDoctorName('')
      setSpecialty('')
      setClinic('')
      setDoctorEmail('')
      setDoctorPhone('')
      onSaved()
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 422) {
        const fieldErrors = { ...error.fieldErrors }
        if ('name' in fieldErrors) fieldErrors.name = t('ap.errDoctorName')
        setDoctorErrors(fieldErrors)
        focusFirstInvalid()
      } else {
        setDoctorFormError(describeApiError(error, t))
      }
    } finally {
      setSavingDoctor(false)
    }
  }

  async function handleLinkCaregiver(event: FormEvent) {
    event.preventDefault()
    const email = linkEmail.trim()
    if (email === '') {
      setLinkErrors({ caregiver_email: t('ap.errLinkEmail') })
      setLinkFormError(null)
      focusFirstInvalid()
      return
    }

    setLinking(true)
    setLinkErrors({})
    setLinkFormError(null)
    try {
      await linkCaregiver(profile.id, {
        caregiverEmail: email,
        relationship: linkRelationship.trim(),
      })
      notify(t('ap.toastCaregiverLinked'))
      setLinkEmail('')
      setLinkRelationship('')
      // The link endpoint returns a message, not the caregiver record —
      // refetch so the linked list below shows the new entry.
      onSaved()
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 404) {
        setLinkFormError(t('ap.errCaregiverNotFound'))
      } else if (error instanceof ApiError && error.status === 409) {
        setLinkFormError(t('ap.errCaregiverAlreadyLinked'))
      } else if (error instanceof ApiError && error.status === 422) {
        const fieldErrors = { ...error.fieldErrors }
        if ('caregiver_email' in fieldErrors) {
          fieldErrors.caregiver_email = t('ap.errLinkEmailFormat')
        }
        setLinkErrors(fieldErrors)
        focusFirstInvalid()
      } else {
        setLinkFormError(describeApiError(error, t))
      }
    } finally {
      setLinking(false)
    }
  }

  return (
    <>
      {!isOwner && (
        <Banner tone="info">{t('ap.editingProfile', { name: profile.name })}</Banner>
      )}

      <form onSubmit={handleProfileSave} noValidate className="flex flex-col gap-6">
        <Card as="div">
          <h2 className="mb-4 text-[1.35rem] font-extrabold text-ink">
            {t('ap.sectionElderly')}
          </h2>
          {profileFormError && <Banner tone="danger">{profileFormError}</Banner>}
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            <TextField
              id="patient-name"
              name="name"
              label={t('ap.fld.name')}
              value={name}
              onValueChange={setName}
              required
              error={profileErrors.name}
            />
            <TextField
              id="patient-age"
              name="age"
              label={t('ap.fld.age')}
              value={age}
              onValueChange={setAge}
              inputMode="numeric"
              error={profileErrors.age}
            />
            <TextField
              id="patient-phone"
              name="phone"
              label={t('ap.fld.phone')}
              value={phone}
              onValueChange={setPhone}
              type="tel"
              inputMode="tel"
              error={profileErrors.phone}
            />
            <TextField
              id="patient-address"
              name="address"
              label={t('ap.fld.address')}
              value={address}
              onValueChange={setAddress}
              error={profileErrors.address}
            />
            {isOwner ? (
              <TextField
                id="patient-timezone"
                name="timezone"
                label={t('profiles.timezone')}
                value={timezone}
                onValueChange={setTimezone}
                placeholder="Asia/Kolkata"
                error={profileErrors.timezone}
              />
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-[1.08rem] font-bold text-ink">{t('profiles.timezone')}</p>
                <p className="rounded-2xl border-2 border-line bg-canvas px-4 py-3 text-[1.1rem] text-muted">
                  {profile.timezone}
                </p>
              </div>
            )}
            <div className="md:col-span-2">
              <TextAreaField
                id="patient-notes"
                name="notes"
                label={t('ap.fld.notes')}
                value={notes}
                onValueChange={setNotes}
                error={profileErrors.notes}
              />
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button type="submit" variant="primary" size="lg" disabled={savingProfile}>
              {savingProfile ? t('common.loading') : t('ap.saveProfile')}
            </Button>
          </div>
        </Card>
      </form>

      <form onSubmit={handleScheduleSave} noValidate className="flex flex-col gap-6">
        <Card as="div">
          <h2 className="mb-4 text-[1.35rem] font-extrabold text-ink">
            {t('ap.sectionSchedule')}
          </h2>
          <p className="mb-4 text-[1.05rem] text-muted">
            {existingSchedule !== null ? t('ap.scheduleHintUpdate') : t('ap.scheduleHintCreate')}
          </p>
          {scheduleFormError && <Banner tone="danger">{scheduleFormError}</Banner>}
          <div className="grid gap-5 md:grid-cols-2">
            <SelectField
              id="schedule-frequency"
              label={t('ap.fld.frequency')}
              value={frequency}
              onValueChange={(value) => setFrequency(value as ScheduleFrequency)}
              options={[
                { value: 'monthly', label: t('ap.freq.monthly') },
                { value: 'weekly', label: t('ap.freq.weekly') },
              ]}
              error={scheduleErrors.frequency}
            />
            <TextField
              id="schedule-day"
              label={t('ap.fld.dayOfMonth')}
              value={dayOfMonth}
              onValueChange={setDayOfMonth}
              inputMode="numeric"
              hint="1–28"
              error={scheduleErrors.day_of_month}
            />
            <TextField
              id="schedule-time"
              label={t('ap.fld.time')}
              value={time}
              onValueChange={setTime}
              type="time"
              error={scheduleErrors.time}
            />
            <TextField
              id="schedule-reason"
              label={t('ap.fld.reason')}
              value={reason}
              onValueChange={setReason}
              error={scheduleErrors.reason}
            />
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button type="submit" variant="primary" size="lg" disabled={savingSchedule}>
              {savingSchedule ? t('common.loading') : t('ap.saveSchedule')}
            </Button>
          </div>
        </Card>
      </form>

      <form onSubmit={handleDoctorSave} noValidate className="flex flex-col gap-6">
        <Card as="div">
          <h2 className="mb-4 text-[1.35rem] font-extrabold text-ink">{t('ap.sectionDoctor')}</h2>
          {profile.doctors.length > 0 && (
            <section className="mb-4" aria-labelledby={`saved-doctors-${profile.id}`}>
              <h3
                id={`saved-doctors-${profile.id}`}
                className="text-[1.15rem] font-extrabold text-ink"
              >
                {t('ap.savedDoctors')}
              </h3>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {profile.doctors.map((doctor) => (
                  <li key={doctor.id} className="text-[1.05rem] text-ink">
                    <span className="font-bold">{doctor.name}</span>
                    {doctor.specialty !== '' && (
                      <span className="text-muted"> — {doctor.specialty}</span>
                    )}
                    {doctor.clinic !== '' && <span className="text-muted">, {doctor.clinic}</span>}
                    {doctor.email !== '' && <span className="text-muted"> · {doctor.email}</span>}
                    {doctor.phone !== '' && <span className="text-muted"> · {doctor.phone}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {doctorFormError && <Banner tone="danger">{doctorFormError}</Banner>}
          <div className="grid gap-5 md:grid-cols-2">
            <TextField
              id="doctor-name"
              label={t('ap.fld.name')}
              value={doctorName}
              onValueChange={setDoctorName}
              required
              error={doctorErrors.name}
            />
            <TextField
              id="doctor-specialty"
              label={t('ap.fld.specialty')}
              value={specialty}
              onValueChange={setSpecialty}
              error={doctorErrors.specialty}
            />
            <TextField
              id="doctor-clinic"
              label={t('ap.fld.clinic')}
              value={clinic}
              onValueChange={setClinic}
              error={doctorErrors.clinic}
            />
            <TextField
              id="doctor-phone"
              label={t('ap.fld.phone')}
              value={doctorPhone}
              onValueChange={setDoctorPhone}
              type="tel"
              inputMode="tel"
              error={doctorErrors.phone}
            />
            <div className="md:col-span-2">
              <TextField
                id="doctor-email"
                label={t('ap.fld.email')}
                value={doctorEmail}
                onValueChange={setDoctorEmail}
                type="email"
                inputMode="email"
                error={doctorErrors.email}
              />
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button type="submit" variant="primary" size="lg" disabled={savingDoctor}>
              {savingDoctor ? t('common.loading') : t('ap.saveDoctor')}
            </Button>
          </div>
        </Card>
      </form>

      <Card as="div">
        <h2 className="mb-4 text-[1.35rem] font-extrabold text-ink">
          {t('ap.sectionCaregiver')}
        </h2>
        <section aria-labelledby={`linked-caregivers-${profile.id}`}>
          <h3
            id={`linked-caregivers-${profile.id}`}
            className="text-[1.15rem] font-extrabold text-ink"
          >
            {t('ap.linkedCaregivers')}
          </h3>
          {profile.caregivers.length === 0 ? (
            <p className="mt-1 text-[1.05rem] text-muted">{t('profiles.none')}</p>
          ) : (
            <ul className="mt-1.5 flex flex-col gap-2.5">
              {profile.caregivers.map((caregiver) => (
                <li
                  key={caregiver.id}
                  className="rounded-2xl border-2 border-line bg-canvas px-4 py-3 text-[1.05rem] text-ink"
                >
                  <span className="font-bold">{caregiver.name}</span>
                  {caregiver.relationship !== '' && (
                    <span className="text-muted"> — {caregiver.relationship}</span>
                  )}
                  <span className="block text-muted">{caregiver.email}</span>
                  {caregiver.phone !== '' && (
                    <span className="block text-muted">{caregiver.phone}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Linking is owner-only: caregiver accounts never see this form. */}
        {isOwner && (
          <form onSubmit={handleLinkCaregiver} noValidate className="mt-6">
            <h3 className="text-[1.15rem] font-extrabold text-ink">{t('ap.linkFormTitle')}</h3>
            <p className="mt-1 mb-3 text-[1.02rem] text-muted">
              {t('ap.linkFormDesc')}
            </p>
            {linkFormError && <Banner tone="danger">{linkFormError}</Banner>}
            <div className="mt-3 grid gap-5 md:grid-cols-2">
              <TextField
                id="link-caregiver-email"
                label={t('ap.fld.linkEmail')}
                value={linkEmail}
                onValueChange={setLinkEmail}
                type="email"
                inputMode="email"
                autoComplete="off"
                required
                error={linkErrors.caregiver_email}
              />
              <TextField
                id="link-caregiver-relationship"
                label={t('ap.fld.relationship')}
                value={linkRelationship}
                onValueChange={setLinkRelationship}
                error={linkErrors.relationship}
              />
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button type="submit" variant="primary" size="lg" disabled={linking}>
                {linking ? t('common.loading') : t('ap.linkCaregiver')}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </>
  )
}

export function AppointmentSetupPage() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const {
    status,
    loadError,
    profiles,
    profile,
    schedules,
    schedulesStatus,
    schedulesError,
    reload,
  } = useSetupData()

  const isOwner = user?.role === 'elderly'

  let content: ReactNode
  if (status === 'idle' || status === 'loading') {
    content = <LoadingRow />
  } else if (status === 'error') {
    content = (
      <Banner tone="danger" title={t('profiles.loadErrorTitle')}>
        <p>{describeApiError(loadError, t)}</p>
        <Button variant="secondary" className="mt-3" onClick={reload}>
          {t('common.retry')}
        </Button>
      </Banner>
    )
  } else if (profile === null) {
    content =
      profiles.length === 0 ? (
        // Elderly account without a profile yet (D7).
        <Banner tone="info" title={t('ap.noProfileTitle')}>
          <p>{t('ap.noProfileBody')}</p>
          <Link
            to="/profiles"
            className={`${buttonStyles('primary', 'lg')} mt-3 inline-flex`}
          >
            {t('ap.noProfileAction')}
          </Link>
        </Banner>
      ) : (
        // Caregiver with linked profiles but no explicit choice yet.
        <Banner tone="info" title={t('ap.selectProfileTitle')}>
          <p>{t('ap.selectProfileBody')}</p>
          <Link
            to="/profiles"
            className={`${buttonStyles('primary', 'lg')} mt-3 inline-flex`}
          >
            {t('nav.profiles')}
          </Link>
        </Banner>
      )
  } else if (schedulesStatus === 'loading') {
    content = <LoadingRow />
  } else if (schedulesStatus === 'error') {
    content = (
      <Banner tone="danger" title={t('ap.schedulesErrorTitle')}>
        <p>{describeApiError(schedulesError, t)}</p>
        <Button variant="secondary" className="mt-3" onClick={reload}>
          {t('common.retry')}
        </Button>
      </Banner>
    )
  } else {
    content = (
      <SetupForm
        key={profile.id}
        profile={profile}
        schedules={schedules}
        isOwner={isOwner}
        onSaved={reload}
      />
    )
  }

  return (
    <div>
      <PageHeader title={t('ap.setupTitle')} subtitle={t('ap.setupDesc')}>
        <Link to="/appointments" className={buttonStyles('secondary', 'lg')}>
          <ArrowLeft className="size-5" aria-hidden="true" />
          {t('common.back')}
        </Link>
      </PageHeader>

      <div className="flex flex-col gap-6">{content}</div>
    </div>
  )
}
