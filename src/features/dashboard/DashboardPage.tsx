import { Link } from 'react-router-dom'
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
import { useAppState } from '../../state/AppState'
import { Banner } from '../../components/ui/Banner'
import { Badge, SimulatedPill } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { buttonStyles } from '../../components/ui/buttonStyles'
import { Card, CardText, CardTitle, PageHeader } from '../../components/ui/Card'
import { DEMO_DENTAL_DATE, DEMO_TODAY } from '../../config/app'
import { localized } from '../../i18n/translations'

export function DashboardPage() {
  const { t, lang } = useLanguage()
  const { profile, caregiver, doctor, tasks, completions } = useAppState()

  const totalTasks = tasks.filter((task) => task.active).length
  const doneTasks = tasks.filter((task) => completions[task.id]).length
  const missing = totalTasks - doneTasks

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
      badge: (
        <Badge tone={missing > 0 ? 'info' : 'success'} wrap>
          {t('rt.progress', { done: doneTasks, total: totalTasks })}
        </Badge>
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
    ...(missing > 0 ? [{ text: t('dash.attention.tasks', { count: missing }), tone: 'info' as const }] : []),
    { text: t('dash.attention.dental', { date: localized(DEMO_DENTAL_DATE, lang) }), tone: 'success' },
  ]

  return (
    <div>
      <PageHeader
        title={t('dash.greeting', { name: profile.name.split(' ')[0] })}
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
          <div className="grid gap-5 md:grid-cols-2">
            <Card className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Users className="size-7 text-primary" aria-hidden="true" />
                <div>
                  <p className="text-[1.02rem] font-bold text-muted">{t('dash.caregiverLabel')}</p>
                  <p className="text-[1.2rem] font-extrabold text-ink">{caregiver.name}</p>
                  <p className="text-[1rem] text-muted">{caregiver.relationship}</p>
                </div>
              </div>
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
              <Link to="/appointments/setup" className={buttonStyles('secondary', 'md', 'self-start')}>
                {t('ap.editSetup')}
              </Link>
            </Card>

            <Card className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Stethoscope className="size-7 text-primary" aria-hidden="true" />
                <div>
                  <p className="text-[1.02rem] font-bold text-muted">{t('dash.doctorLabel')}</p>
                  <p className="text-[1.2rem] font-extrabold text-ink">{doctor.name}</p>
                  <p className="text-[1rem] text-muted">{doctor.specialty}</p>
                </div>
              </div>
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
              <p className="text-[1.02rem] text-muted">{doctor.clinic}</p>
            </Card>
          </div>
        </section>

        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[1.08rem] font-bold text-ink">
              {t('rt.progress', { done: doneTasks, total: totalTasks })}
            </p>
            <p className="text-[1rem] text-muted">{localized(DEMO_TODAY, lang)}</p>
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
