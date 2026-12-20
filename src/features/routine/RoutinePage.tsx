import { useState, type ReactNode } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useSetupData } from '../../state/SetupDataContext'
import { useRoutineData } from '../../state/RoutineDataContext'
import { useAuth } from '../../auth/AuthContext'
import { describeApiError } from '../../api/errors'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { Card, PageHeader } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { LoadingRow } from '../../components/ui/LoadingRow'
import { RoutineTabs } from './RoutineTabs'
import { Link } from 'react-router-dom'
import { buttonStyles } from '../../components/ui/buttonStyles'
import { formatChecklistDate } from '../../i18n/format'
import type { ChecklistTask } from '../../api/types'

/**
 * Daily checklist (Phase 3 Stage 2): tasks, completions and counts come
 * from the API via `RoutineDataContext` for the explicitly selected
 * profile. Completion taps are server-confirmed (Q8) — the UI only
 * changes after the backend answers. The checklist shows the elderly
 * person's local date exactly as the backend resolved it (Q5).
 */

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
  const {
    status: setupStatus,
    loadError: setupError,
    profiles,
    profile,
    reload: reloadSetup,
    selectedProfileId,
  } = useSetupData()
  const {
    status: routineStatus,
    loadError: routineError,
    checklist,
    reload,
    completeTask,
    undoCompletion,
  } = useRoutineData()

  // A failed complete/undo is tagged with the profile it was attempted for,
  // so it can never linger across a profile switch (no effect resets needed).
  const [actionFailure, setActionFailure] = useState<{ id: number; error: unknown } | null>(null)
  const [busy, setBusy] = useState<{ profileId: number; taskId: number } | null>(null)

  const fullName = profile?.name ?? user?.name ?? ''
  const firstName = fullName.split(' ')[0] || fullName

  async function handleToggle(task: ChecklistTask) {
    if (busy !== null || selectedProfileId === null) return
    const forProfile = selectedProfileId
    setBusy({ profileId: forProfile, taskId: task.id })
    setActionFailure(null)
    try {
      if (task.completed) await undoCompletion(task.id)
      else await completeTask(task.id)
    } catch (error: unknown) {
      setActionFailure({ id: forProfile, error })
    } finally {
      setBusy(null)
    }
  }

  const visibleActionError =
    actionFailure !== null && actionFailure.id === selectedProfileId ? actionFailure.error : null
  const busyTaskId = busy !== null && busy.profileId === selectedProfileId ? busy.taskId : null

  let content: ReactNode
  if (setupStatus === 'idle' || setupStatus === 'loading') {
    content = <LoadingRow />
  } else if (setupStatus === 'error') {
    content = (
      <Banner tone="danger" title={t('profiles.loadErrorTitle')}>
        <p>{describeApiError(setupError, t)}</p>
        <Button variant="secondary" className="mt-3" onClick={reloadSetup}>
          {t('common.retry')}
        </Button>
      </Banner>
    )
  } else if (profile === null && profiles.length === 0) {
    content = (
      <Banner tone="info" title={t('ap.noProfileTitle')}>
        <p>{t('ap.noProfileBody')}</p>
        <Link to="/profiles" className={`${buttonStyles('primary', 'lg')} mt-3 inline-flex`}>
          {t('ap.noProfileAction')}
        </Link>
      </Banner>
    )
  } else if (profile === null) {
    content = (
      <Banner tone="info" title={t('ap.selectProfileTitle')}>
        <p>{t('ap.selectProfileBody')}</p>
        <Link to="/profiles" className={`${buttonStyles('primary', 'lg')} mt-3 inline-flex`}>
          {t('nav.profiles')}
        </Link>
      </Banner>
    )
  } else if (routineStatus === 'loading' || routineStatus === 'idle') {
    content = <LoadingRow />
  } else if (routineStatus === 'error') {
    content = (
      <Banner tone="danger" title={t('rt.loadErrorTitle')}>
        <p>{describeApiError(routineError, t)}</p>
        <Button variant="secondary" className="mt-3" onClick={reload}>
          {t('common.retry')}
        </Button>
      </Banner>
    )
  } else if (checklist === null) {
    content = <LoadingRow />
  } else {
    const total = checklist.activeCount
    const doneCount = checklist.completedCount
    const percent = total === 0 ? 0 : Math.round((doneCount / total) * 100)

    content = (
      <div className="flex flex-col gap-6">
        {visibleActionError !== null && (
          <Banner tone="danger" title={t('rt.actionErrorTitle')}>
            <p>{describeApiError(visibleActionError, t)}</p>
          </Banner>
        )}

        <Card>
          <h2 className="text-[1.5rem] leading-tight font-extrabold text-ink sm:text-[1.7rem]">
            {t('rt.greeting', { name: firstName })}
          </h2>

          {/* The elder's local day, exactly as the backend resolved it (Q5). */}
          <p className="mt-2 text-[1.05rem] font-bold text-muted">
            {t('rt.checklistDate', { date: formatChecklistDate(checklist.date, lang) })}
          </p>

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

          {checklist.tasks.length === 0 ? (
            <Banner tone="neutral">{t('rt.empty')}</Banner>
          ) : (
            <ul className="flex flex-col gap-4">
              {checklist.tasks.map((task) => {
                const completion = task.completion
                const reported = task.completed && completion !== null
                const isBusy = busyTaskId === task.id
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
                          {reported ? (
                            <Check className="size-7" />
                          ) : (
                            <span className="text-[1.1rem] font-extrabold">○</span>
                          )}
                        </span>
                        <div>
                          <p className="text-[0.98rem] font-bold text-muted">{task.timeLabel}</p>
                          <p className="text-[1.3rem] leading-snug font-extrabold text-ink sm:text-[1.4rem]">
                            {task.title}
                          </p>
                          {task.notes && <p className="text-[1.02rem] text-muted">{task.notes}</p>}
                          <div className="mt-1.5">
                            {reported ? (
                              <Badge tone="success" wrap>
                                {completion.verificationStatus === 'self_reported'
                                  ? t('rt.reportedAt', {
                                      time: formatReportedAt(completion.reportedAt, lang),
                                    })
                                  : t('rt.reported')}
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
                        onClick={() => handleToggle(task)}
                        disabled={isBusy}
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
      </div>
    )
  }

  return (
    <div>
      <PageHeader title={t('rt.title')} subtitle={t('rt.subtitle')} />

      <RoutineTabs />

      {content}
    </div>
  )
}
