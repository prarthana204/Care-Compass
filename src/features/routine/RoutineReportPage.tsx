import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Lock, Send } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useSetupData } from '../../state/SetupDataContext'
import { useRoutineData } from '../../state/RoutineDataContext'
import { useToast } from '../../state/ToastProvider'
import { ApiError, describeApiError } from '../../api/errors'
import { fetchReport, fetchReportSummaries, finalizeReport } from '../../api/routines'
import { Badge, SimulatedPill } from '../../components/ui/Badge'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { buttonStyles } from '../../components/ui/buttonStyles'
import { Card, PageHeader } from '../../components/ui/Card'
import { Field } from '../../components/ui/Field'
import { LoadingRow } from '../../components/ui/LoadingRow'
import { Modal } from '../../components/ui/Modal'
import { RoutineTabs } from './RoutineTabs'
import { localized } from '../../i18n/translations'
import { formatChecklistDate, isFutureDate, localDateInTimeZone } from '../../i18n/format'
import { DEMO_TODAY } from '../../config/app'
import { demoReportPerson, demoRoutineCompletions, demoRoutineTasks } from '../../data/demoRoutine'
import type { DailyReport, ReportSummaryEntry } from '../../api/types'

/**
 * Family report (Phase 3 Stage 3).
 *
 * The real report comes from the backend: the history list
 * (GET /routines/reports), the selected date's snapshot
 * (GET /routines/reports/{day}) and explicit finalization
 * (POST /routines/reports/finalize) — all for the explicitly selected
 * profile. The page never recalculates a report, never claims a
 * finalization the server did not confirm, and caps the date picker at
 * the elderly person's local today (decision 10/11).
 *
 * Below the real experience sits the clearly labelled SAMPLE report
 * (decision 1): fictional person, own pill/banner, simulated Share,
 * no finalize action — it never mixes with backend report data.
 */

interface ReportKey {
  profileId: number
  day: string
}

function timeFromIso(iso: string, lang: 'en' | 'hi' | 'bn'): string {
  try {
    return new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit' }).format(
      new Date(iso),
    )
  } catch {
    return iso.slice(11, 16)
  }
}

interface SummaryItem {
  label: string
  value: number
  tone: 'success' | 'warning' | 'info'
}

/** Server-count tiles — the same component backs the real and sample reports. */
function SummaryTiles({ items }: { items: SummaryItem[] }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {items.map((item) => (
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
  )
}

export function RoutineReportPage() {
  const { t, lang } = useLanguage()
  const { notify } = useToast()
  const {
    status: setupStatus,
    loadError: setupError,
    profiles,
    profile,
    reload: reloadSetup,
    selectedProfileId,
  } = useSetupData()
  const { checklist } = useRoutineData()

  // Elder-local "today": the backend-resolved checklist date when it is
  // loaded, otherwise computed from the profile's timezone — never the
  // browser clock (decision 10).
  const today = checklist?.date ?? (profile !== null ? localDateInTimeZone(profile.timezone) : null)

  // Selected report date, tagged with the profile it belongs to: switching
  // profiles falls back to the new profile's default date without any
  // effect resets (Stage 2 D12 rule).
  const [selection, setSelection] = useState<ReportKey | null>(null)
  const selectedDate =
    selection !== null && selection.profileId === selectedProfileId ? selection.day : today

  // History list, tagged by profile id.
  const [summaries, setSummaries] = useState<{ id: number; value: ReportSummaryEntry[] } | null>(
    null,
  )
  const [summariesError, setSummariesError] = useState<{ id: number; error: unknown } | null>(null)
  const [summariesKey, setSummariesKey] = useState(0)

  // The selected date's report, tagged by profile id + day.
  const [detail, setDetail] = useState<{ key: ReportKey; report: DailyReport } | null>(null)
  const [detailError, setDetailError] = useState<{ key: ReportKey; error: unknown } | null>(null)
  const [detailKey, setDetailKey] = useState(0)

  // Finalization confirmation dialog — the target is frozen when it opens,
  // so the confirm button finalizes exactly the date it describes.
  const [confirmTarget, setConfirmTarget] = useState<ReportKey | null>(null)
  const [finalizing, setFinalizing] = useState(false)
  const [finalizeError, setFinalizeError] = useState<unknown>(null)
  const finalizingRef = useRef(false)

  const summariesReady =
    summaries !== null && selectedProfileId !== null && summaries.id === selectedProfileId
  const summariesFailed =
    summariesError !== null && selectedProfileId !== null && summariesError.id === selectedProfileId
  const detailReady =
    detail !== null &&
    selectedProfileId !== null &&
    selectedDate !== null &&
    detail.key.profileId === selectedProfileId &&
    detail.key.day === selectedDate
  const detailFailed =
    detailError !== null &&
    selectedProfileId !== null &&
    selectedDate !== null &&
    detailError.key.profileId === selectedProfileId &&
    detailError.key.day === selectedDate

  useEffect(() => {
    if (selectedProfileId === null) return
    const forProfile = selectedProfileId
    let cancelled = false
    fetchReportSummaries(forProfile)
      .then((value) => {
        if (!cancelled) {
          setSummaries({ id: forProfile, value })
          setSummariesError(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setSummariesError({ id: forProfile, error })
      })
    return () => {
      cancelled = true
    }
  }, [selectedProfileId, summariesKey])

  useEffect(() => {
    if (selectedProfileId === null || selectedDate === null) return
    const key: ReportKey = { profileId: selectedProfileId, day: selectedDate }
    let cancelled = false
    fetchReport(key.profileId, key.day)
      .then((report) => {
        if (!cancelled) {
          setDetail({ key, report })
          setDetailError(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setDetailError({ key, error })
      })
    return () => {
      cancelled = true
    }
  }, [selectedProfileId, selectedDate, detailKey])

  async function handleFinalize() {
    if (finalizingRef.current || confirmTarget === null) return
    const { profileId, day } = confirmTarget
    finalizingRef.current = true
    setFinalizing(true)
    setFinalizeError(null)
    try {
      const frozen = await finalizeReport(profileId, day)
      // Server-confirmed: patch from the actual response, then refresh
      // both the detail and the history from the backend.
      setDetail({ key: { profileId, day }, report: frozen })
      setDetailError(null)
      setDetailKey((key) => key + 1)
      setSummariesKey((key) => key + 1)
      setConfirmTarget(null)
      notify(t('rt.reportFinalizedToast'))
    } catch (error: unknown) {
      setFinalizeError(error)
      // 409 = the report is already finalized (e.g. finalized elsewhere):
      // keep the dialog open with the conflict, and refresh so the frozen
      // state appears behind it once the user closes the dialog.
      if (error instanceof ApiError && error.status === 409) {
        setDetailError(null)
        setDetailKey((key) => key + 1)
        setSummariesKey((key) => key + 1)
      }
    } finally {
      finalizingRef.current = false
      setFinalizing(false)
    }
  }

  const entries = summariesReady && summaries !== null ? summaries.value : []
  const report = detailReady && detail !== null ? detail.report : null

  // ---- sample report data (kept strictly separate from the backend) ----
  const activeTasks = demoRoutineTasks.slice().sort((a, b) => a.minutes - b.minutes)
  const sampleSummary: SummaryItem[] = [
    {
      label: t('rt.reportSummaryReported'),
      value: activeTasks.filter((task) => demoRoutineCompletions[task.id]).length,
      tone: 'success',
    },
    {
      label: t('rt.reportSummaryMissing'),
      value: activeTasks.filter((task) => !demoRoutineCompletions[task.id]).length,
      tone: 'warning',
    },
    { label: t('rt.reportSummaryTotal'), value: activeTasks.length, tone: 'info' },
  ]

  // ---- real report: loading / error / empty / ready ----
  let reportContent: ReactNode
  if (detailFailed && detailError !== null) {
    reportContent = (
      <Banner tone="danger" title={t('rt.reportLoadErrorTitle')}>
        <p>{describeApiError(detailError.error, t)}</p>
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => {
            setDetailError(null)
            setDetailKey((key) => key + 1)
          }}
        >
          {t('common.retry')}
        </Button>
      </Banner>
    )
  } else if (report === null || selectedDate === null) {
    reportContent = <LoadingRow />
  } else if (report.rows.length === 0) {
    // No tasks on this date: distinguish "nothing exists yet" (decision 7/8)
    // from "this particular date was empty".
    const globalEmpty = summariesReady && entries.length === 0
    reportContent = (
      <Card>
        <Banner tone="info" title={globalEmpty ? t('rt.reportEmptyTitle') : undefined}>
          <p>{globalEmpty ? t('rt.reportEmptyBody') : t('rt.reportNoTasks')}</p>
        </Banner>
      </Card>
    )
  } else {
    const canFinalize = !report.finalized && today !== null && !isFutureDate(report.date, today)
    reportContent = (
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[1.3rem] font-extrabold text-ink">
              {t('rt.reportFor', { date: formatChecklistDate(report.date, lang) })}
            </h3>
            <p className="mt-1 text-[1.05rem] text-muted">
              {t('rt.reportGeneratedAt', { time: timeFromIso(report.generatedAt, lang) })}
            </p>
            {report.finalized && report.finalizedAt !== null && (
              <p className="text-[1.05rem] text-muted">
                {t('rt.reportFinalizedMeta', {
                  time: timeFromIso(report.finalizedAt, lang),
                  name: report.finalizedBy ?? '—',
                })}
              </p>
            )}
          </div>
          <Badge tone={report.finalized ? 'success' : 'warning'}>
            {report.finalized ? t('rt.reportStatusFinalized') : t('rt.reportStatusProvisional')}
          </Badge>
        </div>

        {/* Counts are the server's summary — never recalculated here. */}
        <div className="mt-5">
          <SummaryTiles
            items={[
              {
                label: t('rt.reportSummaryReported'),
                value: report.summary.completed,
                tone: 'success',
              },
              { label: t('rt.reportSummaryMissing'), value: report.summary.missing, tone: 'warning' },
              { label: t('rt.reportSummaryTotal'), value: report.summary.total, tone: 'info' },
            ]}
          />
        </div>

        {!report.finalized && (
          <div className="mt-4">
            <Banner tone="info">{t('rt.reportProvisionalNote')}</Banner>
          </div>
        )}

        {/* One ordered list (backend order: minutes, then id) with clear
            status indicators — completed and missed tasks together. */}
        <ul className="mt-5 flex flex-col gap-3">
          {report.rows.map((row) => {
            const completed = row.status !== 'not_reported'
            let statusText: string
            if (row.status === 'verified' && row.reportedAt !== null) {
              statusText = t('rt.reportStatus.verified', {
                time: timeFromIso(row.reportedAt, lang),
                name: row.reportedBy ?? '—',
              })
            } else if (completed && row.reportedAt !== null) {
              statusText =
                row.reportedBy !== null
                  ? t('rt.reportStatus.reportedBy', {
                      time: timeFromIso(row.reportedAt, lang),
                      name: row.reportedBy,
                    })
                  : t('rt.reportStatus.reported', { time: timeFromIso(row.reportedAt, lang) })
            } else {
              statusText = t('rt.reportStatus.missing')
            }
            return (
              <li
                key={row.taskId}
                className={`flex flex-col gap-2 rounded-2xl border-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
                  completed ? 'border-[#9ed3b8] bg-success-soft' : 'border-line bg-canvas'
                }`}
              >
                <div>
                  <p className="text-[1.05rem] font-bold text-muted">{row.timeLabel}</p>
                  <p className="text-[1.15rem] font-extrabold text-ink">{row.title}</p>
                  <p className="text-[1rem] text-ink/85">{statusText}</p>
                  {row.notes !== '' && (
                    <p className="mt-1 text-[1rem] text-muted wrap-anywhere">{row.notes}</p>
                  )}
                </div>
                <Badge tone={completed ? 'success' : 'warning'} wrap>
                  {completed ? t('rt.reported') : t('rt.notReported')}
                </Badge>
              </li>
            )
          })}
        </ul>

        {/* Amendments recorded by the backend — display only, no new
            amendment workflow is created (decision 13). */}
        {report.amendments.length > 0 && (
          <div className="mt-5">
            <h3 className="text-[1.15rem] font-extrabold text-ink">{t('rt.reportAmendments')}</h3>
            <ul className="mt-2 flex flex-col gap-2">
              {report.amendments.map((amendment) => (
                <li
                  key={amendment.id}
                  className="rounded-2xl border-2 border-line bg-canvas px-4 py-3"
                >
                  <p className="text-[1.05rem] text-ink wrap-anywhere">{amendment.reason}</p>
                  <p className="mt-1 text-[0.98rem] text-muted">
                    {t('rt.reportAmendmentMeta', {
                      name: amendment.recordedBy ?? '—',
                      date: formatChecklistDate(amendment.reportDate, lang),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {canFinalize && detail !== null && (
          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                setFinalizeError(null)
                setConfirmTarget(detail.key)
              }}
            >
              <Lock className="size-6" aria-hidden="true" />
              {t('rt.reportFinalize')}
            </Button>
          </div>
        )}
      </Card>
    )
  }

  // ---- history list ----
  let historyContent: ReactNode
  if (summariesFailed && summariesError !== null) {
    historyContent = (
      <Banner tone="danger" title={t('rt.reportLoadErrorTitle')}>
        <p>{describeApiError(summariesError.error, t)}</p>
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => {
            setSummariesError(null)
            setSummariesKey((key) => key + 1)
          }}
        >
          {t('common.retry')}
        </Button>
      </Banner>
    )
  } else if (!summariesReady) {
    historyContent = <LoadingRow />
  } else if (entries.length === 0) {
    historyContent = <p className="text-[1.05rem] text-muted">{t('rt.reportHistoryEmpty')}</p>
  } else {
    historyContent = (
      <ul className="flex flex-col gap-2">
        {entries.map((entry) => {
          const isActive = entry.date === selectedDate
          return (
            <li key={entry.date}>
              <button
                type="button"
                onClick={() => {
                  if (selectedProfileId !== null) {
                    setSelection({ profileId: selectedProfileId, day: entry.date })
                  }
                }}
                aria-current={isActive ? 'date' : undefined}
                className={`w-full rounded-2xl border-2 px-4 py-3 text-left focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isActive ? 'border-primary bg-primary-soft' : 'border-line bg-canvas hover:bg-surface'
                }`}
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[1.05rem] font-bold text-ink">
                    {formatChecklistDate(entry.date, lang)}
                  </span>
                  {entry.finalized && <Badge tone="success">{t('rt.reportStatusFinalized')}</Badge>}
                </span>
                <span className="mt-1 block text-[0.98rem] text-muted">
                  {t('rt.reportHistoryCounts', { completed: entry.completed, total: entry.total })}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    )
  }

  // ---- gate ladder (Stage 0/1 auth + Stage 1 profile selection) ----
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
  } else {
    content = (
      <div className="flex flex-col gap-6">
        <section aria-labelledby="live-report-heading">
          <h2
            id="live-report-heading"
            className="mb-3 text-[1.5rem] leading-tight font-extrabold text-ink sm:text-[1.7rem]"
          >
            {t('rt.reportSectionTitle')}
          </h2>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="flex flex-col gap-6 lg:col-span-2">
              <Card>
                <Field
                  id="report-date"
                  label={t('rt.reportPickDate')}
                  hint={t('rt.reportDateHint')}
                >
                  <input
                    id="report-date"
                    type="date"
                    value={selectedDate ?? ''}
                    max={today ?? undefined}
                    onChange={(event) => {
                      const day = event.target.value
                      if (day === '' || selectedProfileId === null) return
                      setSelection({ profileId: selectedProfileId, day })
                    }}
                    className="w-full min-h-14 rounded-2xl border-2 border-line bg-surface px-4 py-3 text-[1.12rem] text-ink focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </Field>
              </Card>

              {reportContent}
            </div>

            <div className="flex flex-col gap-6">
              <Card>
                <h3 className="text-[1.2rem] font-extrabold text-ink">
                  {t('rt.reportHistoryTitle')}
                </h3>
                <div className="mt-3">{historyContent}</div>
              </Card>
            </div>
          </div>
        </section>

        {/* ---- SAMPLE report (decision 1): fictional, labelled, never
            finalized, never mixed with backend report data. The section
            heading mirrors the real report's heading so the sample stays
            easy to find below it (post-Stage-3 bug fix). ---- */}
        <section aria-labelledby="sample-report-heading">
          <h2
            id="sample-report-heading"
            className="mb-3 text-[1.5rem] leading-tight font-extrabold text-ink sm:text-[1.7rem]"
          >
            {t('rt.sampleSectionTitle')}
          </h2>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <SimulatedPill label={t('rt.sampleLabel')} />
                  <h3 className="text-[1.35rem] font-extrabold text-ink">
                    {t('rt.sampleTitle')}
                  </h3>
                </div>
                <p className="mt-2 text-[1.05rem] text-muted">{t('rt.sampleDesc')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone="neutral">{demoReportPerson.name}</Badge>
                <Badge tone="neutral">{t('rt.sampleAge', { age: demoReportPerson.age })}</Badge>
              </div>
            </div>

            <div className="mt-4">
              <Banner tone="warning">{t('common.demoBanner')}</Banner>
            </div>

            <div className="mt-5">
              <p className="text-[1.3rem] font-extrabold text-ink">
                {t('rt.reportFor', { date: localized(DEMO_TODAY, lang) })}
              </p>
              <p className="mt-1 text-[1.05rem] text-muted">{t('rt.reportGenerated')}</p>
            </div>

            <div className="mt-5">
              <SummaryTiles items={sampleSummary} />
            </div>

            <ul className="mt-5 flex flex-col gap-3">
              {activeTasks.map((task) => {
                const at = demoRoutineCompletions[task.id]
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

            {/* Share stays, clearly marked as simulated (decision 14). */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="xl"
                onClick={() => notify(t('rt.reportShareToast'))}
              >
                <Send className="size-6" aria-hidden="true" />
                {t('rt.reportShare')}
              </Button>
              <Badge tone="neutral">{t('common.simulated')}</Badge>
            </div>
          </Card>
        </section>

        <Banner tone="info" title={t('rt.reportFootnote')}>
          {t('rt.selfReportNote')}
        </Banner>
      </div>
    )
  }

  return (
    <div>
      <PageHeader title={t('rt.reportTitle')} subtitle={t('rt.reportDesc')} />

      <RoutineTabs />

      {content}

      {/* Finalization confirmation (decision 17): names the date, explains
          the immutable snapshot, requires an explicit confirm. */}
      <Modal
        open={confirmTarget !== null}
        title={t('rt.reportFinalizeConfirmTitle')}
        onClose={() => {
          if (!finalizing) {
            setConfirmTarget(null)
            setFinalizeError(null)
          }
        }}
        footer={
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                setConfirmTarget(null)
                setFinalizeError(null)
              }}
              disabled={finalizing}
            >
              {t('common.cancel')}
            </Button>
            <Button variant="primary" onClick={handleFinalize} disabled={finalizing}>
              {finalizing ? t('common.loading') : t('rt.reportFinalizeConfirmAction')}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-[1.1rem] leading-relaxed text-ink">
            {t('rt.reportFinalizeConfirmBody', {
              date: confirmTarget !== null ? formatChecklistDate(confirmTarget.day, lang) : '',
            })}
          </p>
          {finalizeError !== null && (
            <Banner tone="danger" title={t('rt.reportFinalizeErrorTitle')}>
              <p>{describeApiError(finalizeError, t)}</p>
            </Banner>
          )}
        </div>
      </Modal>
    </div>
  )
}
