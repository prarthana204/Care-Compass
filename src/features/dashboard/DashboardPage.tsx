import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import {
  CalendarDays,
  ChevronRight,
  ListChecks,
  Mail,
  MessageCircleHeart,
  Phone,
  Stethoscope,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useRoutineData } from '../../state/RoutineDataContext'
import { useSetupData } from '../../state/SetupDataContext'
import { useAuth } from '../../auth/AuthContext'
import { describeApiError } from '../../api/errors'
import { Banner } from '../../components/ui/Banner'
import { Badge, SimulatedPill } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { buttonStyles } from '../../components/ui/buttonStyles'
import { Card, CardText, CardTitle, PageHeader } from '../../components/ui/Card'
import { LoadingRow } from '../../components/ui/LoadingRow'
import { DEMO_DENTAL_DATE, DEMO_TODAY } from '../../config/app'
import { formatChecklistDate } from '../../i18n/format'
import { localized } from '../../i18n/translations'

/**
 * Dashboard (Phase 3 Stage 1 + Stage 2): the greeting comes from the
 * signed-in account and the contact cards come from the selected elderly
 * profile via `SetupDataContext`. Routine progress and the tasks entry of
 * the attention list come from the API checklist (`RoutineDataContext`,
 * Q1) with explicit loading / error / no-profile states — mock task
 * numbers are never shown. Other demo dates stay (Stage 1, D8).
 */

export function DashboardPage() {
  const { t, lang } = useLanguage()
  const { user } = useAuth()
  const {
    status,
    loadError,
    profiles,
    profile,
    reload,
  } = useSetupData()
  const { status: routineStatus, checklist } = useRoutineData()

  // Routine progress is API-backed (Stage 2, Q1): explicit states only —
  // mock task numbers are never displayed.
  const routineReady = routineStatus === 'ready' && checklist !== null
  const routinePending = status === 'idle' || status === 'loading' || routineStatus === 'loading'
  const totalTasks = routineReady ? checklist.activeCount : 0
  const doneTasks = routineReady ? checklist.completedCount : 0
  const missing = routineReady ? totalTasks - doneTasks : 0

  // Greet the signed-in account (API-backed); elderly accounts and their
  // profile share the same name, so the historic greeting is unchanged.
  const displayName = user?.name ?? profile?.name ?? ''
  const greetingName = displayName.split(' ')[0] || displayName

  const caregiver = profile?.caregivers[0] ?? null
  const doctor = profile?.doctors[0] ?? null

  const features = [
    {
      to: '/appointments',
      icon: CalendarDays,
      title: t('dash.cardAppointmentsTitle'),
      desc: t('dash.cardAppointmentsDesc'),
      badge: (
        <Badge tone="warning" wrap>
          {t('ap.status.requested')}
        </Badge>
      ),
    },
    {
      to: '/routine',
      icon: ListChecks,
      title: t('dash.cardRoutineTitle'),
      desc: t('dash.cardRoutineDesc'),
      badge: routineReady ? (
        <Badge tone={missing > 0 ? 'info' : 'success'} wrap>
          {t('rt.progress', { done: doneTasks, total: totalTasks })}
        </Badge>
      ) : routinePending ? (
        <Badge tone="neutral" wrap>
          {t('common.loading')}
        </Badge>
      ) : (
        // Loading failed / no profile selected / no selection: hide rather
        // than show numbers that might be wrong (Q1).
        null
      ),
    },
    {
      to: '/companion/talk',
      icon: MessageCircleHeart,
      title: t('dash.cardCompanionTitle'),
      desc: t('dash.cardCompanionDesc'),
      badge: <Badge tone="neutral">{t('common.mockOnly')}</Badge>,
    },
  ]

  const attention: { text: string; tone: 'warning' | 'info' | 'success' }[] = [
    { text: t('dash.attention.appointment'), tone: 'warning' },
    ...(routineReady && missing > 0
      ? [{ text: t('dash.attention.tasks', { count: missing }), tone: 'info' as const }]
      : []),
    { text: t('dash.attention.dental', { date: localized(DEMO_DENTAL_DATE, lang) }), tone: 'success' },
  ]

  let contactsContent: ReactNode
  if (status === 'idle' || status === 'loading') {
    contactsContent = <LoadingRow />
  } else if (status === 'error') {
    contactsContent = (
      <Banner tone="danger" title={t('profiles.loadErrorTitle')}>
        <p>{describeApiError(loadError, t)}</p>
        <Button variant="secondary" className="mt-3" onClick={reload}>
          {t('common.retry')}
        </Button>
      </Banner>
    )
  } else if (profile === null && profiles.length === 0) {
    contactsContent = (
      <Banner tone="info" title={t('ap.noProfileTitle')}>
        <p>{t('ap.noProfileBody')}</p>
        <Link to="/profiles" className={`${buttonStyles('primary', 'lg')} mt-3 inline-flex`}>
          {t('ap.noProfileAction')}
        </Link>
      </Banner>
    )
  } else if (profile === null) {
    contactsContent = (
      <Banner tone="info" title={t('ap.selectProfileTitle')}>
        <p>{t('ap.selectProfileBody')}</p>
        <Link to="/profiles" className={`${buttonStyles('primary', 'lg')} mt-3 inline-flex`}>
          {t('nav.profiles')}
        </Link>
      </Banner>
    )
  } else {
    contactsContent = (
      <div className="grid gap-5 md:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Users className="size-7 text-primary" aria-hidden="true" />
            <div>
              <p className="text-[1.02rem] font-bold text-muted">{t('dash.caregiverLabel')}</p>
              {caregiver !== null && (
                <>
                  <p className="text-[1.2rem] font-extrabold text-ink">{caregiver.name}</p>
                  {caregiver.relationship !== '' && (
                    <p className="text-[1rem] text-muted">{caregiver.relationship}</p>
                  )}
                </>
              )}
            </div>
          </div>
          {caregiver !== null ? (
            <dl className="flex flex-col gap-2 text-[1.08rem]">
              <div className="flex items-center gap-2.5 text-ink">
                <Phone className="size-5 shrink-0 text-muted" aria-hidden="true" />
                <dd>{caregiver.phone}</dd>
              </div>
              <div className="flex items-center gap-2.5 text-ink">
                <Mail className="size-5 shrink-0 text-muted" aria-hidden="true" />
                <dd className="break-all">{caregiver.email}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-[1.05rem] text-muted">{t('dash.emptyCaregiver')}</p>
          )}
          <Link to="/appointments/setup" className={buttonStyles('secondary', 'md', 'self-start')}>
            {t('ap.editSetup')}
          </Link>
        </Card>

        <Card className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Stethoscope className="size-7 text-primary" aria-hidden="true" />
            <div>
              <p className="text-[1.02rem] font-bold text-muted">{t('dash.doctorLabel')}</p>
              {doctor !== null && (
                <>
                  <p className="text-[1.2rem] font-extrabold text-ink">{doctor.name}</p>
                  {doctor.specialty !== '' && (
                    <p className="text-[1rem] text-muted">{doctor.specialty}</p>
                  )}
                </>
              )}
            </div>
          </div>
          {doctor !== null ? (
            <>
              <dl className="flex flex-col gap-2 text-[1.08rem]">
                <div className="flex items-center gap-2.5 text-ink">
                  <Phone className="size-5 shrink-0 text-muted" aria-hidden="true" />
                  <dd>{doctor.phone}</dd>
                </div>
                <div className="flex items-center gap-2.5 text-ink">
                  <Mail className="size-5 shrink-0 text-muted" aria-hidden="true" />
                  <dd className="break-all">{doctor.email}</dd>
                </div>
              </dl>
              {doctor.clinic !== '' && (
                <p className="text-[1.02rem] text-muted">{doctor.clinic}</p>
              )}
            </>
          ) : (
            <p className="text-[1.05rem] text-muted">{t('dash.emptyDoctor')}</p>
          )}
        </Card>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={t('dash.greeting', { name: greetingName })}
        subtitle={localized(DEMO_TODAY, lang)}
      >
        <SimulatedPill label={t('common.mockOnly')} />
      </PageHeader>

      <div className="flex flex-col gap-6">
        <Banner tone="warning">{t('common.demoBanner')}</Banner>

        <section aria-labelledby="attention-heading">
          <h2 id="attention-heading" className="mb-3 text-[1.35rem] font-extrabold text-ink">
            {t('dash.attentionTitle')}
          </h2>
          <ul className="flex flex-col gap-3">
            {attention.map((item) => (
              <li
                key={item.text}
                className="flex items-start gap-3 rounded-2xl border-2 border-line bg-surface px-4 py-3.5"
              >
                <TriangleAlert
                  className={`mt-0.5 size-6 shrink-0 ${
                    item.tone === 'warning'
                      ? 'text-warning'
                      : item.tone === 'success'
                        ? 'text-success'
                        : 'text-primary'
                  }`}
                  aria-hidden="true"
                />
                <p className="text-[1.08rem] leading-snug text-ink">{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="features-heading">
          <h2 id="features-heading" className="mb-3 text-[1.35rem] font-extrabold text-ink">
            {t('dash.featuresTitle')}
          </h2>
          <div className="grid gap-5 lg:grid-cols-3">
            {features.map((feature) => (
              <Card key={feature.to} className="flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-dark">
                    <feature.icon className="size-8" aria-hidden="true" />
                  </span>
                  {feature.badge}
                </div>
                <CardTitle>{feature.title}</CardTitle>
                <CardText className="flex-1">{feature.desc}</CardText>
                <Link
                  to={feature.to}
                  className={buttonStyles('primary', 'lg', 'w-full sm:w-auto')}
                  aria-label={`${t('dash.openFeature')}: ${feature.title}`}
                >
                  {t('dash.openFeature')}
                  <ChevronRight className="size-5" aria-hidden="true" />
                </Link>
              </Card>
            ))}
          </div>
        </section>

        <section aria-labelledby="contacts-heading">
          <h2 id="contacts-heading" className="mb-3 text-[1.35rem] font-extrabold text-ink">
            {t('dash.contactsTitle')}
          </h2>
          {contactsContent}
        </section>

        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            {routineReady ? (
              <>
                <p className="text-[1.08rem] font-bold text-ink">
                  {t('rt.progress', { done: doneTasks, total: totalTasks })}
                </p>
                {/* The elderly person's local day, straight from the API (Q5). */}
                <p className="text-[1rem] text-muted">{formatChecklistDate(checklist.date, lang)}</p>
              </>
            ) : routinePending ? (
              <LoadingRow />
            ) : (
              <p className="text-[1rem] text-muted">{t('rt.progressUnavailable')}</p>
            )}
          </div>
          <Link to="/routine" className={buttonStyles('secondary', 'lg')}>
            {t('rt.tabToday')}
            <ChevronRight className="size-5" aria-hidden="true" />
          </Link>
        </Card>

        <div className="flex justify-end">
          <Button variant="ghost" size="md" onClick={() => window.scrollTo({ top: 0 })}>
            ↑ Top
          </Button>
        </div>
      </div>
    </div>
  )
}
