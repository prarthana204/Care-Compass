import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Pencil, Plus, Trash } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useSetupData } from '../../state/SetupDataContext'
import { useRoutineData } from '../../state/RoutineDataContext'
import { useToast } from '../../state/ToastProvider'
import { ApiError } from '../../api/client'
import { describeApiError } from '../../api/errors'
import { Badge } from '../../components/ui/Badge'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { Card, PageHeader } from '../../components/ui/Card'
import { LoadingRow } from '../../components/ui/LoadingRow'
import { TextField, TextAreaField } from '../../components/ui/Field'
import { Modal, ModalConfirmActions } from '../../components/ui/Modal'
import { RoutineTabs } from './RoutineTabs'
import type { ChecklistTask } from '../../api/types'
import { Link } from 'react-router-dom'
import { buttonStyles } from '../../components/ui/buttonStyles'

/**
 * Task setup (Phase 3 Stage 2): the list and every mutation go through
 * the API (`RoutineDataContext`) for the explicitly selected profile.
 * Success toasts appear only after the server confirms the write; 422
 * validation errors land on the matching form fields; every other failure
 * (401/403/404/network) is shown honestly with a retry where sensible.
 */

interface DraftState {
  id: number | null
  title: string
  timeLabel: string
  notes: string
}

const EMPTY_DRAFT: DraftState = { id: null, title: '', timeLabel: '', notes: '' }

const TITLE_MAX = 160

function minutesFromTimeLabel(value: string): number {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(value.trim())
  if (!match) return 24 * 60
  let hours = Number(match[1])
  const minutes = Number(match[2])
  const meridiem = match[3]?.toUpperCase()
  if (meridiem === 'PM' && hours < 12) hours += 12
  if (meridiem === 'AM' && hours === 12) hours = 0
  return hours * 60 + minutes
}

export function TaskManagerPage() {
  const { t } = useLanguage()
  const { notify } = useToast()
  const {
    status: setupStatus,
    loadError: setupError,
    profiles,
    profile,
    reload: reloadSetup,
  } = useSetupData()
  const { status: routineStatus, loadError: routineError, checklist, reload, createTask, updateTask, deleteTask } =
    useRoutineData()

  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT)
  const [editorOpen, setEditorOpen] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; time?: string }>({})
  const [saveError, setSaveError] = useState<unknown>(null)
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<ChecklistTask | null>(null)
  const [deleteError, setDeleteError] = useState<unknown>(null)
  const [deleting, setDeleting] = useState(false)

  // Ref guards: a double click must never fire the same POST twice.
  const savingRef = useRef(false)
  const deletingRef = useRef(false)

  const canManage = profile !== null && checklist !== null && routineStatus === 'ready'

  function openEditor(task?: ChecklistTask) {
    setErrors({})
    setSaveError(null)
    setDraft(
      task
        ? { id: task.id, title: task.title, timeLabel: task.timeLabel, notes: task.notes }
        : EMPTY_DRAFT,
    )
    setEditorOpen(true)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (savingRef.current) return

    const title = draft.title.trim()
    const nextErrors: { title?: string; time?: string } = {}
    if (!title) nextErrors.title = t('rt.errTitle')
    else if (title.length > TITLE_MAX) nextErrors.title = t('rt.errTitleTooLong')
    if (!draft.timeLabel.trim()) nextErrors.time = t('rt.errTime')
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    savingRef.current = true
    setSaving(true)
    setSaveError(null)
    try {
      // `minutes` is always sent alongside `time_label` (M6) so the
      // server never recomputes it with its own parsing rules.
      const values = {
        title,
        timeLabel: draft.timeLabel.trim(),
        notes: draft.notes.trim(),
        minutes: minutesFromTimeLabel(draft.timeLabel),
      }
      if (draft.id !== null) {
        await updateTask(draft.id, values)
        notify(t('rt.updatedToast'))
      } else {
        await createTask(values)
        notify(t('rt.addedToast'))
      }
      setEditorOpen(false)
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 422) {
        // Map server-side field failures onto the matching inputs.
        const mapped: { title?: string; time?: string } = {}
        if ('title' in error.fieldErrors) mapped.title = t('rt.errTitle')
        if ('time_label' in error.fieldErrors) mapped.time = t('rt.errTime')
        if (mapped.title !== undefined || mapped.time !== undefined) {
          setErrors((current) => ({ ...current, ...mapped }))
        } else {
          setSaveError(error)
        }
      } else {
        // 401 (global handler redirects), 403, 404, network, 500…
        setSaveError(error)
      }
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (pendingDelete === null || deletingRef.current) return
    deletingRef.current = true
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteTask(pendingDelete.id)
      notify(t('rt.removedToast'))
      setPendingDelete(null)
    } catch (error: unknown) {
      // Keep the dialog open so the failure is visible, not swallowed.
      setDeleteError(error)
    } finally {
      deletingRef.current = false
      setDeleting(false)
    }
  }

  let listContent: ReactNode
  if (setupStatus === 'idle' || setupStatus === 'loading') {
    listContent = <LoadingRow />
  } else if (setupStatus === 'error') {
    listContent = (
      <Banner tone="danger" title={t('profiles.loadErrorTitle')}>
        <p>{describeApiError(setupError, t)}</p>
        <Button variant="secondary" className="mt-3" onClick={reloadSetup}>
          {t('common.retry')}
        </Button>
      </Banner>
    )
  } else if (profile === null && profiles.length === 0) {
    listContent = (
      <Banner tone="info" title={t('ap.noProfileTitle')}>
        <p>{t('ap.noProfileBody')}</p>
        <Link to="/profiles" className={`${buttonStyles('primary', 'lg')} mt-3 inline-flex`}>
          {t('ap.noProfileAction')}
        </Link>
      </Banner>
    )
  } else if (profile === null) {
    listContent = (
      <Banner tone="info" title={t('ap.selectProfileTitle')}>
        <p>{t('ap.selectProfileBody')}</p>
        <Link to="/profiles" className={`${buttonStyles('primary', 'lg')} mt-3 inline-flex`}>
          {t('nav.profiles')}
        </Link>
      </Banner>
    )
  } else if (routineStatus === 'loading' || routineStatus === 'idle') {
    listContent = <LoadingRow />
  } else if (routineStatus === 'error' || checklist === null) {
    listContent = (
      <Banner tone="danger" title={t('rt.loadErrorTitle')}>
        <p>{describeApiError(routineError, t)}</p>
        <Button variant="secondary" className="mt-3" onClick={reload}>
          {t('common.retry')}
        </Button>
      </Banner>
    )
  } else {
    // Tasks are rendered exactly in the backend's order (minutes, id).
    listContent = (
      <div className="flex flex-col gap-6">
        <Banner tone="info">{t('rt.recurNote')}</Banner>

        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="info">{t('rt.taskCount', { count: checklist.tasks.length })}</Badge>
        </div>

        {checklist.tasks.length === 0 ? (
          <Banner tone="neutral">{t('rt.empty')}</Banner>
        ) : (
          <ul className="flex flex-col gap-4">
            {checklist.tasks.map((task) => (
              <li key={task.id}>
                <Card as="div" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[1.15rem] font-extrabold text-ink">{task.title}</p>
                    <p className="text-[1.05rem] font-bold text-primary">{task.timeLabel}</p>
                    {task.notes && <p className="text-[1.02rem] text-muted">{task.notes}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
                    <Button variant="secondary" size="md" onClick={() => openEditor(task)}>
                      <Pencil className="size-5" aria-hidden="true" />
                      {t('rt.editTask')}
                    </Button>
                    <Button variant="danger" size="md" onClick={() => {
                      setDeleteError(null)
                      setPendingDelete(task)
                    }}>
                      <Trash className="size-5" aria-hidden="true" />
                      {t('rt.deleteTask')}
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-3">
          <Button variant="primary" size="xl" onClick={() => openEditor()}>
            <Plus className="size-6" aria-hidden="true" />
            {t('rt.addTask')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader title={t('rt.tasksTitle')} subtitle={t('rt.tasksDesc')}>
        {canManage && (
          <Button variant="primary" size="lg" onClick={() => openEditor()}>
            <Plus className="size-6" aria-hidden="true" />
            {t('rt.addTask')}
          </Button>
        )}
      </PageHeader>

      <RoutineTabs />

      {listContent}

      <Modal
        open={editorOpen}
        title={draft.id !== null ? t('rt.editTask') : t('rt.addTask')}
        onClose={() => setEditorOpen(false)}
        footer={
          <ModalConfirmActions
            onCancel={() => setEditorOpen(false)}
            onConfirm={() => {
              const form = document.getElementById('task-form') as HTMLFormElement | null
              form?.requestSubmit()
            }}
            confirmLabel={saving ? t('common.loading') : t('common.save')}
          />
        }
      >
        <form id="task-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
          {saveError !== null && (
            <Banner tone="danger" title={t('rt.actionErrorTitle')}>
              <p>{describeApiError(saveError, t)}</p>
            </Banner>
          )}
          <TextField
            id="task-title"
            label={t('rt.fldTitle')}
            value={draft.title}
            onValueChange={(value) => setDraft({ ...draft, title: value })}
            required
            error={errors.title}
          />
          <TextField
            id="task-time"
            label={t('rt.fldTime')}
            value={draft.timeLabel}
            onValueChange={(value) => setDraft({ ...draft, timeLabel: value })}
            required
            error={errors.time}
            placeholder="8:30 AM"
          />
          <TextAreaField
            id="task-notes"
            label={t('rt.fldNotes')}
            value={draft.notes}
            onValueChange={(value) => setDraft({ ...draft, notes: value })}
            rows={2}
          />
        </form>
      </Modal>

      <Modal
        open={pendingDelete !== null}
        title={t('rt.deleteTask')}
        onClose={() => setPendingDelete(null)}
        footer={
          <ModalConfirmActions
            variant="danger"
            onCancel={() => setPendingDelete(null)}
            onConfirm={handleDelete}
            confirmLabel={deleting ? t('common.loading') : t('rt.deleteTask')}
          />
        }
      >
        {deleteError !== null && (
          <Banner tone="danger" title={t('rt.actionErrorTitle')}>
            <p>{describeApiError(deleteError, t)}</p>
          </Banner>
        )}
        <p className="text-[1.12rem] leading-relaxed text-ink">
          {t('rt.deleteConfirm', { title: pendingDelete?.title ?? '' })}
        </p>
      </Modal>
    </div>
  )
}
