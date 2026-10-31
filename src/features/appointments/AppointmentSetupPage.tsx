import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useAppState } from '../../state/AppState'
import { useToast } from '../../state/ToastProvider'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { buttonStyles } from '../../components/ui/buttonStyles'
import { Card, PageHeader } from '../../components/ui/Card'
import { SelectField, TextAreaField, TextField } from '../../components/ui/Field'
import type { AppointmentFrequency } from '../../data/types'

type FormErrors = Partial<Record<'name' | 'caregiverPhone' | 'doctorEmail', string>>

export function AppointmentSetupPage() {
  const { t } = useLanguage()
  const { notify } = useToast()
  const navigate = useNavigate()
  const { profile, caregiver, doctor, schedule, saveSetup } = useAppState()

  const [name, setName] = useState(profile.name)
  const [age, setAge] = useState(String(profile.age))
  const [phone, setPhone] = useState(profile.phone)
  const [address, setAddress] = useState(profile.address)
  const [notes, setNotes] = useState(profile.notes)

  const [caregiverName, setCaregiverName] = useState(caregiver.name)
  const [relationship, setRelationship] = useState(caregiver.relationship)
  const [caregiverPhone, setCaregiverPhone] = useState(caregiver.phone)
  const [caregiverEmail, setCaregiverEmail] = useState(caregiver.email)

  const [doctorName, setDoctorName] = useState(doctor.name)
  const [specialty, setSpecialty] = useState(doctor.specialty)
  const [clinic, setClinic] = useState(doctor.clinic)
  const [doctorEmail, setDoctorEmail] = useState(doctor.email)
  const [doctorPhone, setDoctorPhone] = useState(doctor.phone)

  const [frequency, setFrequency] = useState<AppointmentFrequency>(schedule.frequency)
  const [dayOfMonth, setDayOfMonth] = useState(String(schedule.dayOfMonth))
  const [time, setTime] = useState(schedule.time)
  const [reason, setReason] = useState(schedule.reason)

  const [errors, setErrors] = useState<FormErrors>({})

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: FormErrors = {}
    if (!name.trim()) nextErrors.name = t('ap.errName')
    if (!caregiverPhone.trim()) nextErrors.caregiverPhone = t('ap.errCaregiverPhone')
    if (!doctorEmail.trim()) nextErrors.doctorEmail = t('ap.errDoctorEmail')
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      const firstInvalid = document.querySelector<HTMLElement>('[aria-invalid="true"]')
      firstInvalid?.focus()
      return
    }

    saveSetup({
      profile: {
        name: name.trim(),
        age: Number(age) || 0,
        phone: phone.trim(),
        address: address.trim(),
        notes: notes.trim(),
      },
      caregiver: {
        name: caregiverName.trim(),
        relationship: relationship.trim(),
        phone: caregiverPhone.trim(),
        email: caregiverEmail.trim(),
      },
      doctor: {
        name: doctorName.trim(),
        specialty: specialty.trim(),
        clinic: clinic.trim(),
        email: doctorEmail.trim(),
        phone: doctorPhone.trim(),
      },
      schedule: {
        frequency,
        dayOfMonth: Math.min(28, Math.max(1, Number(dayOfMonth) || 1)),
        time: time.trim(),
        reason: reason.trim(),
      },
    })
    notify(t('ap.savedToast'))
    navigate('/appointments')
  }

  return (
    <div>
      <PageHeader title={t('ap.setupTitle')} subtitle={t('ap.setupDesc')}>
        <Link to="/appointments" className={buttonStyles('secondary', 'lg')}>
          <ArrowLeft className="size-5" aria-hidden="true" />
          {t('common.back')}
        </Link>
      </PageHeader>

      <div className="flex flex-col gap-6">
        <Banner tone="warning">{t('common.demoBanner')}</Banner>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
          <Card as="div">
            <h2 className="mb-4 text-[1.35rem] font-extrabold text-ink">
              {t('ap.sectionElderly')}
            </h2>
            <div className="grid gap-5 md:grid-cols-2">
              <TextField
                id="patient-name"
                label={t('ap.fld.name')}
                value={name}
                onValueChange={setName}
                required
                error={errors.name}
              />
              <TextField
                id="patient-age"
                label={t('ap.fld.age')}
                value={age}
                onValueChange={setAge}
                inputMode="numeric"
              />
              <TextField
                id="patient-phone"
                label={t('ap.fld.phone')}
                value={phone}
                onValueChange={setPhone}
                type="tel"
                inputMode="tel"
              />
              <TextField
                id="patient-address"
                label={t('ap.fld.address')}
                value={address}
                onValueChange={setAddress}
              />
              <div className="md:col-span-2">
                <TextAreaField
                  id="patient-notes"
                  label={t('ap.fld.notes')}
                  value={notes}
                  onValueChange={setNotes}
                />
              </div>
            </div>
          </Card>

          <Card as="div">
            <h2 className="mb-4 text-[1.35rem] font-extrabold text-ink">
              {t('ap.sectionCaregiver')}
            </h2>
            <div className="grid gap-5 md:grid-cols-2">
              <TextField
                id="caregiver-name"
                label={t('ap.fld.name')}
                value={caregiverName}
                onValueChange={setCaregiverName}
              />
              <TextField
                id="caregiver-relationship"
                label={t('ap.fld.relationship')}
                value={relationship}
                onValueChange={setRelationship}
              />
              <TextField
                id="caregiver-phone"
                label={t('ap.fld.phone')}
                value={caregiverPhone}
                onValueChange={setCaregiverPhone}
                type="tel"
                inputMode="tel"
                required
                error={errors.caregiverPhone}
              />
              <TextField
                id="caregiver-email"
                label={t('ap.fld.email')}
                value={caregiverEmail}
                onValueChange={setCaregiverEmail}
                type="email"
                inputMode="email"
              />
            </div>
          </Card>

          <Card as="div">
            <h2 className="mb-4 text-[1.35rem] font-extrabold text-ink">{t('ap.sectionDoctor')}</h2>
            <div className="grid gap-5 md:grid-cols-2">
              <TextField
                id="doctor-name"
                label={t('ap.fld.name')}
                value={doctorName}
                onValueChange={setDoctorName}
              />
              <TextField
                id="doctor-specialty"
                label={t('ap.fld.specialty')}
                value={specialty}
                onValueChange={setSpecialty}
              />
              <TextField
                id="doctor-clinic"
                label={t('ap.fld.clinic')}
                value={clinic}
                onValueChange={setClinic}
              />
              <TextField
                id="doctor-phone"
                label={t('ap.fld.phone')}
                value={doctorPhone}
                onValueChange={setDoctorPhone}
                type="tel"
                inputMode="tel"
              />
              <div className="md:col-span-2">
                <TextField
                  id="doctor-email"
                  label={t('ap.fld.email')}
                  value={doctorEmail}
                  onValueChange={setDoctorEmail}
                  type="email"
                  inputMode="email"
                  required
                  error={errors.doctorEmail}
                />
              </div>
            </div>
          </Card>

          <Card as="div">
            <h2 className="mb-4 text-[1.35rem] font-extrabold text-ink">
              {t('ap.sectionSchedule')}
            </h2>
            <div className="grid gap-5 md:grid-cols-2">
              <SelectField
                id="schedule-frequency"
                label={t('ap.fld.frequency')}
                value={frequency}
                onValueChange={(value) => setFrequency(value as AppointmentFrequency)}
                options={[
                  { value: 'monthly', label: t('ap.freq.monthly') },
                  { value: 'weekly', label: t('ap.freq.weekly') },
                ]}
              />
              <TextField
                id="schedule-day"
                label={t('ap.fld.dayOfMonth')}
                value={dayOfMonth}
                onValueChange={setDayOfMonth}
                inputMode="numeric"
                hint="1–28"
              />
              <TextField
                id="schedule-time"
                label={t('ap.fld.time')}
                value={time}
                onValueChange={setTime}
                type="time"
              />
              <TextField
                id="schedule-reason"
                label={t('ap.fld.reason')}
                value={reason}
                onValueChange={setReason}
              />
            </div>
          </Card>

          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="primary" size="xl">
              {t('ap.saveSetup')}
            </Button>
            <Link to="/appointments" className={buttonStyles('secondary', 'xl')}>
              {t('common.cancel')}
            </Link>
          </div>
        </form>
      </div>
    </div>
  )
}
