import { Check, RotateCcw } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useAppState } from '../../state/AppState'
import { useSetupData } from '../../state/SetupDataContext'
import { useAuth } from '../../auth/AuthContext'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { Card, PageHeader } from '../../components/ui/Card'
import { Badge, SimulatedPill } from '../../components/ui/Badge'
import { RoutineTabs } from './RoutineTabs'
import { localized } from '../../i18n/translations'

function formatReportedAt(iso: string, lang: 'en' | 'hi' | 'bn'): string {
  try {
    return new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit' }).format(
      new Date(iso),
    )
  } catch {
    return iso.slice(11, 16)
  }
}

export function RoutinePage() {
  const { t, lang } = useLanguage()
  const { user } = useAuth()
  const { profile } = useSetupData()
  const { tasks, completions, toggleCompletion, resetDay } = useAppState()

  const fullName = profile?.name ?? user?.name ?? ''
  const firstName = fullName.split(' ')[0] || fullName

  const activeTasks = tasks.filter((task) => task.active).slice().sort((a, b) => a.minutes - b.minutes)
  const doneCount = activeTasks.filter((task) => completions[task.id]).length
  const total = activeTasks.length
  const percent = total === 0 ? 0 : Math.round((doneCount / total) * 100)

  return (
    <div>
      <PageHeader title={t('rt.title')} subtitle={t('rt.subtitle')}>
        <SimulatedPill label={t('common.mockOnly')} />
      </PageHeader>

      <RoutineTabs />

      <div className="flex flex-col gap-6">
        <Card>
          <h2 className="text-[1.5rem] leading-tight font-extrabold text-ink sm:text-[1.7rem]">
            {t('rt.greeting', { name: firstName })}
          </h2>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="text-[1.2rem] font-bold text-ink" aria-live="polite">
              {t('rt.progress', { done: doneCount, total })}
            </p>
            <Badge tone={doneCount === total ? 'success' : 'info'}>{percent}%</Badge>
          </div>

          <div
            className="mt-3 h-5 w-full overflow-hidden rounded-full border-2 border-line bg-canvas"
            role="progressbar"
            aria-valuenow={doneCount}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-label={t('rt.progress', { done: doneCount, total })}
          >
            <div
              className="h-full rounded-full bg-success transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
        </Card>

        <section aria-labelledby="tasks-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 id="tasks-heading" className="text-[1.35rem] font-extrabold text-ink">
              {t('rt.tabToday')}
            </h2>
            <span className="text-[1.05rem] font-bold text-muted">
              {t('rt.taskCount', { count: total })}
            </span>
          </div>

          {activeTasks.length === 0 ? (
            <Banner tone="neutral">{t('rt.empty')}</Banner>
          ) : (
            <ul className="flex flex-col gap-4">
              {activeTasks.map((task) => {
                const reportedAt = completions[task.id]
                const reported = Boolean(reportedAt)
                const label = localized(task.titleByLang, lang, task.title)
                return (
                  <li key={task.id}>
                    <Card
                      as="div"
                      className={`flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${
                        reported ? 'border-[#9ed3b8] bg-success-soft' : ''
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        <span
                          className={`flex size-12 shrink-0 items-center justify-center rounded-2xl border-2 ${
                            reported
                              ? 'border-success bg-success text-white'
                              : 'border-line bg-canvas text-muted'
                          }`}
                          aria-hidden="true"
                        >
                          {reported ? <Check className="size-7" /> : <span className="text-[1.1rem] font-extrabold">○</span>}
                        </span>
                        <div>
                          <p className="text-[0.98rem] font-bold text-muted">{task.timeLabel}</p>
                          <p className="text-[1.3rem] leading-snug font-extrabold text-ink sm:text-[1.4rem]">
                            {label}
                          </p>
                          {task.notes && <p className="text-[1.02rem] text-muted">{task.notes}</p>}
                          <div className="mt-1.5">
                            {reported ? (
                              <Badge tone="success" wrap>
                                {t('rt.reportedAt', {
                                  time: formatReportedAt(reportedAt, lang),
                                })}
                              </Badge>
                            ) : (
                              <Badge tone="neutral" wrap>
                                {t('rt.notReported')}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <Button
                        variant={reported ? 'secondary' : 'success'}
                        size="xl"
                        className="w-full sm:w-auto sm:min-w-56"
                        onClick={() => toggleCompletion(task.id)}
                        aria-pressed={reported}
                      >
                        {reported ? (
                          <>
                            <RotateCcw className="size-6" aria-hidden="true" />
                            {t('rt.undo')}
                          </>
                        ) : (
                          <>
                            <Check className="size-6" aria-hidden="true" />
                            {t('rt.markDone')}
                          </>
                        )}
                      </Button>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <Banner tone="info" title={t('rt.selfReportNote')}>
          {t('rt.reportFootnote')}
        </Banner>

        <div>
          <Button variant="ghost" size="md" onClick={resetDay}>
            <RotateCcw className="size-5" aria-hidden="true" />
            {t('rt.resetDay')}
          </Button>
        </div>
      </div>
    </div>
  )
}
