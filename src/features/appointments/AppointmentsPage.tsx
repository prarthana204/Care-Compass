import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Mail, ShieldCheck, TriangleAlert } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useAppState } from '../../state/AppState'
import { useSetupData } from '../../state/SetupDataContext'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../state/ToastProvider'
import { describeApiError } from '../../api/errors'
import { Badge, SimulatedPill, type Tone } from '../../components/ui/Badge'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { buttonStyles } from '../../components/ui/buttonStyles'
import { Card, CardText, CardTitle, PageHeader } from '../../components/ui/Card'
import { DetailRow } from '../../components/ui/Field'
import { LoadingRow } from '../../components/ui/LoadingRow'
import { Modal } from '../../components/ui/Modal'
import type { AppointmentRecordStatus, CycleStage, CycleLogEntry } from '../../data/types'
import { mockAppointmentRecords } from '../../data/mockData'
import { interpolate, localized, type TranslationKey } from '../../i18n/translations'

type StepState = 'done' | 'current' | 'upcoming' | 'skipped' | 'notSent'

/** Static walkthrough of the agent's rules — this is the feature's core behaviour. */
const STEP_KEYS: { key: TranslationKey }[] = [
  { key: 'ap.stepReminder' },
  { key: 'ap.stepAsk' },
  { key: 'ap.stepRequest' },
  { key: 'ap.stepDoctor' },
  { key: 'ap.stepConfirm' },
]

const STEP_STATES: Record<CycleStage, StepState[]> = {
  day1Reminder: ['current', 'upcoming', 'upcoming', 'upcoming', 'upcoming'],
  day3Question: ['done', 'current', 'upcoming', 'upcoming', 'upcoming'],
  elderlyNoResponse: ['done', 'current', 'upcoming', 'upcoming', 'upcoming'],
  requestDeclined: ['done', 'done', 'notSent', 'skipped', 'skipped'],
  requestSent: ['done', 'done', 'done', 'current', 'upcoming'],
  awaitingDoctorReply: ['done', 'done', 'done', 'current', 'upcoming'],
  confirmed: ['done', 'done', 'done', 'done', 'done'],
  bookedDirectly: ['done', 'skipped', 'skipped', 'skipped', 'done'],
}

const STEP_LABEL: Record<StepState, TranslationKey> = {
  done: 'ap.stateDone',
  current: 'ap.stateCurrent',
  upcoming: 'ap.stateUpcoming',
  skipped: 'ap.stateSkipped',
  notSent: 'common.notSent',
}

const STEP_TONE: Record<StepState, Tone> = {
  done: 'success',
  current: 'info',
  upcoming: 'neutral',
  skipped: 'neutral',
  notSent: 'warning',
}

const RECORD_STATUS: Record<AppointmentRecordStatus, { tone: Tone; key: TranslationKey }> = {
  requested: { tone: 'warning', key: 'ap.status.requested' },
  confirmed: { tone: 'success', key: 'ap.status.confirmed' },
  completed: { tone: 'neutral', key: 'ap.status.completed' },
  awaiting: { tone: 'info', key: 'ap.status.awaiting' },
}

const LOG_TONE: Record<CycleLogEntry['tone'], Tone> = {
  neutral: 'neutral',
  info: 'info',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
}

export function AppointmentsPage() {
  const { t, lang } = useLanguage()
  const { notify } = useToast()
  const { user } = useAuth()
  const { cycle, setCycleStage, nudgeCaregiver, restartCycle } = useAppState()
  // Setup summary comes from the API-backed context (Stage 1); the cycle
  // itself stays demo state.
  const {
    status: setupStatus,
    loadError: setupLoadError,
    profiles,
    profile,
    schedules,
    reload: reloadSetup,
  } = useSetupData()
  const [draftOpen, setDraftOpen] = useState(false)

  const caregiver = profile?.caregivers[0] ?? null
  const doctor = profile?.doctors[0] ?? null
  const schedule = schedules[0] ?? null
  // The mock Yes/No question still needs names; fall back honestly when
  // no profile/doctor is available yet.
  const questionName = profile?.name ?? user?.name ?? ''
  const questionDoctor = doctor?.name ?? t('ap.doctorFallbackName')

  const stepStates = STEP_STATES[cycle.stage]

  const stagePanel: Record<CycleStage, { title: string; desc: string; tone: Tone }> = {
    day1Reminder: { title: t('ap.stage1Title'), desc: t('ap.stage1Desc'), tone: 'info' },
    day3Question: { title: t('ap.stage2Title'), desc: t('ap.stage2Desc'), tone: 'warning' },
    elderlyNoResponse: {
      title: t('ap.stageNoResponseTitle'),
      desc: t('ap.stageNoResponseDesc'),
      tone: 'danger',
    },
    requestDeclined: { title: t('ap.stageNoTitle'), desc: t('ap.stageNoDesc'), tone: 'warning' },
    requestSent: { title: t('ap.stageYesTitle'), desc: t('ap.stageYesDesc'), tone: 'info' },
    awaitingDoctorReply: { title: t('ap.awaitingTitle'), desc: t('ap.awaitingDesc'), tone: 'warning' },
    confirmed: { title: t('ap.confirmedTitle'), desc: t('ap.confirmedDesc'), tone: 'success' },
    bookedDirectly: {
      title: t('ap.bookedDirectlyTitle'),
      desc: t('ap.bookedDirectlyDesc'),
      tone: 'success',
    },
  }

  const panel = stagePanel[cycle.stage]

  /** Cycle-log keys are stored as strings (see CycleLogEntry) — resolve them against the dictionary. */
  const logT = (key: string) => t(key as TranslationKey)

  return (
    <div>
      <PageHeader title={t('ap.title')} subtitle={t('ap.subtitle')}>
        <Link to="/appointments/setup" className={buttonStyles('primary', 'lg')}>
          {t('ap.editSetup')}
        </Link>
      </PageHeader>

      <div className="flex flex-col gap-6">
        <Banner tone="warning" title={t('common.simulated')}>
          {t('common.demoBanner')}
        </Banner>

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <CardTitle>{t('ap.setupTitle')}</CardTitle>
            <Link to="/appointments/setup" className={buttonStyles('secondary', 'md')}>
              {t('ap.editSetup')}
            </Link>
          </div>
          <CardText className="mb-4">{t('ap.setupDesc')}</CardText>
          {profile === null ? (
            setupStatus === 'idle' || setupStatus === 'loading' ? (
              <LoadingRow />
            ) : setupStatus === 'error' ? (
              <Banner tone="danger" title={t('profiles.loadErrorTitle')}>
                <p>{describeApiError(setupLoadError, t)}</p>
                <Button variant="secondary" className="mt-3" onClick={reloadSetup}>
                  {t('common.retry')}
                </Button>
              </Banner>
            ) : profiles.length === 0 ? (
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
          ) : (
            <>
              <div className="grid gap-x-10 md:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-[1.15rem] font-extrabold text-ink">
                    {t('ap.sectionElderly')}
                  </h3>
                  <dl>
                    <DetailRow label={t('ap.fld.name')} value={profile.name} />
                    <DetailRow
                      label={t('ap.fld.age')}
                      value={profile.age ?? '—'}
                    />
                    <DetailRow label={t('ap.fld.phone')} value={profile.phone || '—'} />
                    <DetailRow label={t('ap.fld.notes')} value={profile.notes || '—'} />
                  </dl>
                </div>
                <div>
                  <h3 className="mb-2 mt-6 text-[1.15rem] font-extrabold text-ink md:mt-0">
                    {t('ap.sectionCaregiver')}
                  </h3>
                  <dl>
                    {caregiver !== null ? (
                      <>
                        <DetailRow label={t('ap.fld.name')} value={caregiver.name} />
                        <DetailRow
                          label={t('ap.fld.relationship')}
                          value={caregiver.relationship || '—'}
                        />
                        <DetailRow label={t('ap.fld.phone')} value={caregiver.phone || '—'} />
                        <DetailRow label={t('ap.fld.email')} value={caregiver.email || '—'} />
                      </>
                    ) : (
                      <DetailRow label={t('ap.fld.name')} value={t('profiles.none')} />
                    )}
                  </dl>
                  <h3 className="mb-2 mt-6 text-[1.15rem] font-extrabold text-ink">
                    {t('ap.sectionDoctor')}
                  </h3>
                  <dl>
                    {doctor !== null ? (
                      <>
                        <DetailRow
                          label={t('ap.fld.name')}
                          value={
                            doctor.specialty !== ''
                              ? `${doctor.name} — ${doctor.specialty}`
                              : doctor.name
                          }
                        />
                        <DetailRow label={t('ap.fld.clinic')} value={doctor.clinic || '—'} />
                        <DetailRow label={t('ap.fld.email')} value={doctor.email || '—'} />
                      </>
                    ) : (
                      <DetailRow label={t('ap.fld.name')} value={t('profiles.none')} />
                    )}
                  </dl>
                </div>
              </div>
              <div className="mt-6 rounded-2xl border-2 border-line bg-canvas p-4">
                <p className="text-[1rem] font-bold text-muted">{t('ap.sectionSchedule')}</p>
                {schedule !== null ? (
                  <>
                    <p className="mt-1 text-[1.15rem] font-bold text-ink">
                      {schedule.frequency === 'monthly'
                        ? `${t('ap.freq.monthly')} — ${t('ap.fld.dayOfMonth')} ${schedule.dayOfMonth}, ${schedule.time}`
                        : `${t('ap.freq.weekly')} — ${schedule.time}`}
                    </p>
                    <p className="text-[1.05rem] text-muted">{schedule.reason || '—'}</p>
                  </>
                ) : (
                  <p className="mt-1 text-[1.05rem] text-muted">{t('ap.noScheduleYet')}</p>
                )}
              </div>
            </>
          )}
        </Card>

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <CardTitle>{t('ap.cycleTitle')}</CardTitle>
              <Badge tone="neutral" wrap>
                {localized(cycle.cycleLabel, lang)}
              </Badge>
            </div>
            <SimulatedPill />
          </div>

          <div className="mb-4 rounded-2xl border-2 border-line bg-canvas p-4">
            <p className="flex items-center gap-2 text-[1.05rem] font-bold text-muted">
              <CalendarDays className="size-5 shrink-0 text-primary" aria-hidden="true" />
              {t('ap.keyDates')}
            </p>
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-6 text-[1.05rem] leading-relaxed text-ink">
              {cycle.keyDates.map((date, index) => (
                <li key={index}>{localized(date, lang)}</li>
              ))}
            </ul>
          </div>

          <Banner tone={panel.tone} title={panel.title}>
            {panel.desc}
          </Banner>

          {/* Stage-specific controls — all local mock state. */}
          <div className="mt-5 flex flex-col gap-4">
            {cycle.stage === 'day1Reminder' && (
              <div className="flex flex-wrap gap-3">
                <Button variant="primary" size="lg" onClick={() => setDraftOpen(true)}>
                  <Mail className="size-5" aria-hidden="true" />
                  {t('ap.viewDraft')}
                </Button>
                <Button variant="secondary" size="lg" onClick={() => setCycleStage('bookedDirectly')}>
                  {t('ap.recordBooking')}
                </Button>
                <Button variant="ghost" size="lg" onClick={() => setCycleStage('day3Question')}>
                  {t('ap.noBookingYet')}
                </Button>
              </div>
            )}

            {cycle.stage === 'day3Question' && (
              <div className="rounded-2xl border-2 border-line bg-canvas p-4 sm:p-5">
                <p className="text-[1.02rem] font-bold text-muted">
                  {t('ap.questionLabel', { name: questionName })}
                </p>
                <p className="mt-2 text-[1.25rem] leading-snug font-bold text-ink">
                  “{t('ap.questionText', { doctor: questionDoctor })}”
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Button
                    variant="success"
                    size="xl"
                    onClick={() => setCycleStage('requestSent')}
                    aria-label={`${t('common.yes')} — ${t('ap.answerYes')}`}
                  >
                    {t('ap.answerYes')}
                  </Button>
                  <Button variant="secondary" size="xl" onClick={() => setCycleStage('requestDeclined')}>
                    {t('ap.answerNo')}
                  </Button>
                  <Button variant="ghost" size="lg" onClick={() => setCycleStage('elderlyNoResponse')}>
                    {t('ap.noAnswer')}
                  </Button>
                </div>
              </div>
            )}

            {cycle.stage === 'requestSent' && (
              <div className="flex flex-wrap gap-3">
                <Button variant="primary" size="lg" onClick={() => setCycleStage('awaitingDoctorReply')}>
                  {t('ap.awaitingTitle')}
                </Button>
                <Button variant="success" size="lg" onClick={() => setCycleStage('confirmed')}>
                  {t('ap.simulateReply')}
                </Button>
              </div>
            )}

            {cycle.stage === 'elderlyNoResponse' && (
              <div className="flex flex-wrap gap-3">
                <Button variant="primary" size="lg" onClick={() => setCycleStage('day3Question')}>
                  {t('ap.remindAgain')}
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    nudgeCaregiver()
                    notify(t('ap.nudgeToast'))
                  }}
                >
                  {t('ap.nudgeCaregiver')}
                </Button>
              </div>
            )}

            {cycle.stage === 'requestDeclined' && (
              <div className="flex flex-wrap gap-3">
                <Button variant="primary" size="lg" onClick={() => setCycleStage('bookedDirectly')}>
                  {t('ap.recordBooking')}
                </Button>
                <Button variant="secondary" size="lg" onClick={() => setCycleStage('day3Question')}>
                  {t('ap.remindAgain')}
                </Button>
              </div>
            )}

            {cycle.stage === 'awaitingDoctorReply' && (
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    nudgeCaregiver()
                    notify(t('ap.nudgeToast'))
                  }}
                >
                  {t('ap.nudgeCaregiver')}
                </Button>
                <Button variant="success" size="lg" onClick={() => setCycleStage('confirmed')}>
                  {t('ap.simulateReply')}
                </Button>
              </div>
            )}

            {cycle.stage === 'confirmed' && (
              <div className="flex flex-col gap-4">
                <div className="rounded-2xl border-2 border-line bg-canvas p-4">
                  <p className="text-[1.02rem] font-bold text-muted">{t('ap.doctorReplyLabel')}</p>
                  <p className="mt-1 text-[1.08rem] leading-relaxed text-ink">{cycle.doctorReply}</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button variant="primary" size="lg" onClick={restartCycle}>
                    {t('ap.startNextCycle')}
                  </Button>
                </div>
              </div>
            )}

            {cycle.stage === 'bookedDirectly' && (
              <Button variant="primary" size="lg" onClick={restartCycle}>
                {t('ap.startNextCycle')}
              </Button>
            )}
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardTitle className="mb-4">{t('ap.timelineTitle')}</CardTitle>
            <ol className="flex flex-col gap-3">
              {STEP_KEYS.map((step, index) => {
                const state = stepStates[index]
                return (
                  <li
                    key={step.key}
                    className={`flex items-start gap-3.5 rounded-2xl border-2 px-4 py-3.5 ${
                      state === 'current'
                        ? 'border-primary bg-primary-soft'
                        : 'border-line bg-canvas'
                    }`}
                  >
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[1.05rem] font-extrabold ${
                        state === 'done'
                          ? 'bg-success text-white'
                          : state === 'current'
                            ? 'bg-primary text-white'
                            : 'bg-surface text-muted border-2 border-line'
                      }`}
                      aria-hidden="true"
                    >
                      {index + 1}
                    </span>
                    <div className="flex-1">
                      <p className="text-[1.08rem] leading-snug font-semibold text-ink">
                        {t(step.key)}
                      </p>
                      <div className="mt-1.5">
                        <Badge tone={STEP_TONE[state]}>{t(STEP_LABEL[state])}</Badge>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          </Card>

          <Card>
            <CardTitle className="mb-4">{t('ap.logTitle')}</CardTitle>
            <ol className="flex flex-col gap-3">
              {cycle.log.map((entry) => (
                <li
                  key={entry.id}
                  className={`rounded-2xl border-2 px-4 py-3 ${
                    entry.tone === 'success'
                      ? 'border-[#9ed3b8] bg-success-soft'
                      : entry.tone === 'danger'
                        ? 'border-[#eaa9ab] bg-danger-soft'
                        : entry.tone === 'warning'
                          ? 'border-[#e6c48a] bg-warning-soft'
                          : 'border-[#9cc4e8] bg-primary-soft'
                  }`}
                >
                  <div className="mb-1.5">
                    <Badge tone={LOG_TONE[entry.tone]}>{logT(entry.dayKey)}</Badge>
                  </div>
                  <p className="text-[1.1rem] font-extrabold text-ink">{logT(entry.titleKey)}</p>
                  <p className="mt-0.5 text-[1.02rem] leading-snug text-ink/85">
                    {interpolate(logT(entry.detailKey), entry.vars)}
                  </p>
                </li>
              ))}
            </ol>

            <div className="mt-5 rounded-2xl border-2 border-line bg-canvas p-4">
              <p className="flex items-center gap-2 text-[1.12rem] font-extrabold text-ink">
                <TriangleAlert className="size-5 text-warning" aria-hidden="true" />
                {t('ap.fallbacksTitle')}
              </p>
              <ul className="mt-2 flex list-disc flex-col gap-2 pl-6 text-[1.05rem] leading-relaxed text-ink/90">
                <li>{t('ap.fallbackElderly')}</li>
                <li>{t('ap.fallbackDoctor')}</li>
              </ul>
            </div>
          </Card>
        </div>

        <Card>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <CardTitle>{t('ap.recordsTitle')}</CardTitle>
            <SimulatedPill label={t('common.mockOnly')} />
          </div>
          <Banner tone="info" className="mb-4">
            <span className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              {t('ap.requestNotConfirmedNote')}
            </span>
          </Banner>
          <ul className="flex flex-col gap-3">
            {mockAppointmentRecords.map((record) => {
              const status = RECORD_STATUS[record.status]
              return (
                <li
                  key={record.id}
                  className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-canvas px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <div>
                    <p className="text-[1.15rem] font-extrabold text-ink">
                      {record.doctorName} <span className="font-medium text-muted">— {record.specialty}</span>
                    </p>
                    <p className="text-[1.05rem] text-ink/90">{record.when}</p>
                    <p className="mt-1 text-[1rem] leading-snug text-muted">{record.note}</p>
                  </div>
                  <Badge tone={status.tone} wrap>
                    {t(status.key)}
                  </Badge>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>

      <Modal
        open={draftOpen}
        title={t('ap.draftTitle')}
        onClose={() => setDraftOpen(false)}
        footer={
          <Button variant="primary" size="lg" onClick={() => setDraftOpen(false)}>
            {t('common.close')}
          </Button>
        }
      >
        <dl>
          <DetailRow label={t('ap.draftTo')} value={cycle.draft.to} />
          <DetailRow label={t('ap.draftSubject')} value={cycle.draft.subject} />
        </dl>
        <div className="rounded-2xl border-2 border-line bg-canvas p-4">
          <pre className="font-sans text-[1.02rem] leading-relaxed whitespace-pre-wrap text-ink">
            {cycle.draft.body}
          </pre>
        </div>
        <Banner tone="warning">{t('ap.draftNotice')}</Banner>
      </Modal>
    </div>
  )
}
