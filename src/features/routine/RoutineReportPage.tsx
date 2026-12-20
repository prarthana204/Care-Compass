import { Send } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useSetupData } from '../../state/SetupDataContext'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../state/ToastProvider'
import { Badge, SimulatedPill } from '../../components/ui/Badge'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { Card, PageHeader } from '../../components/ui/Card'
import { RoutineTabs } from './RoutineTabs'
import { localized } from '../../i18n/translations'
import { DEMO_TODAY } from '../../config/app'
import { demoRoutineCompletions, demoRoutineTasks } from '../../data/demoRoutine'

function timeFromIso(iso: string, lang: 'en' | 'hi' | 'bn'): string {
  try {
    return new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit' }).format(
      new Date(iso),
    )
  } catch {
    return iso.slice(11, 16)
  }
}

export function RoutineReportPage() {
  const { t, lang } = useLanguage()
  const { notify } = useToast()
  const { user } = useAuth()
  const { profile } = useSetupData()
  // Sample/demo report (Q2): reads only its own demo data — never the
  // live checklist in RoutineDataContext.
  const tasks = demoRoutineTasks
  const completions = demoRoutineCompletions
  const reportName = profile?.name ?? user?.name ?? ''

  const activeTasks = tasks.slice().sort((a, b) => a.minutes - b.minutes)
  const reported = activeTasks.filter((task) => completions[task.id])
  const missing = activeTasks.filter((task) => !completions[task.id])

  const summary = [
    { label: t('rt.reportSummaryReported'), value: reported.length, tone: 'success' as const },
    { label: t('rt.reportSummaryMissing'), value: missing.length, tone: 'warning' as const },
    { label: t('rt.reportSummaryTotal'), value: activeTasks.length, tone: 'info' as const },
  ]

  return (
    <div>
      <PageHeader title={t('rt.reportTitle')} subtitle={t('rt.reportDesc')}>
        <SimulatedPill label={t('common.mockOnly')} />
      </PageHeader>

      <RoutineTabs />

      <div className="flex flex-col gap-6">
        <Banner tone="warning">{t('common.demoBanner')}</Banner>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[1.3rem] font-extrabold text-ink">
                {t('rt.reportFor', { date: localized(DEMO_TODAY, lang) })}
              </p>
              <p className="text-[1.05rem] text-muted">{t('rt.reportGenerated')}</p>
            </div>
            <Badge tone="neutral">{reportName}</Badge>
          </div>

          <dl className="mt-5 grid gap-4 sm:grid-cols-3">
            {summary.map((item) => (
              <div
                key={item.label}
                className={`rounded-2xl border-2 p-4 ${
                  item.tone === 'success'
                    ? 'border-[#9ed3b8] bg-success-soft'
                    : item.tone === 'warning'
                      ? 'border-[#e6c48a] bg-warning-soft'
                      : 'border-[#9cc4e8] bg-primary-soft'
                }`}
              >
                <dt className="text-[1.02rem] font-bold text-ink">{item.label}</dt>
                <dd
                  className="mt-1 text-[2.2rem] leading-none font-extrabold text-ink"
                  aria-live="polite"
                >
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <h2 className="mb-4 text-[1.35rem] font-extrabold text-ink">{t('rt.tabReport')}</h2>
          <ul className="flex flex-col gap-3">
            {activeTasks.map((task) => {
              const at = completions[task.id]
              return (
                <li
                  key={task.id}
                  className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-canvas px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div>
                    <p className="text-[1.05rem] font-bold text-muted">{task.timeLabel}</p>
                    <p className="text-[1.15rem] font-extrabold text-ink">
                      {localized(task.titleByLang, lang, task.title)}
                    </p>
                    <p className="text-[1rem] text-ink/85">
                      {at
                        ? t('rt.reportStatus.reported', { time: timeFromIso(at, lang) })
                        : t('rt.reportStatus.missing')}
                    </p>
                  </div>
                  <Badge tone={at ? 'success' : 'warning'}>
                    {at ? t('rt.reported') : t('rt.notReported')}
                  </Badge>
                </li>
              )
            })}
          </ul>
        </Card>

        <Banner tone="info" title={t('rt.reportFootnote')}>
          {t('rt.selfReportNote')}
        </Banner>

        <div className="flex flex-wrap gap-3">
          <Button
            variant="primary"
            size="xl"
            onClick={() => notify(t('rt.reportShareToast'))}
          >
            <Send className="size-6" aria-hidden="true" />
            {t('rt.reportShare')}
          </Button>
        </div>
      </div>
    </div>
  )
}
