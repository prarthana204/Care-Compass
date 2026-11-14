import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useAppState } from '../../state/AppState'
import { useToast } from '../../state/ToastProvider'
import { Badge } from '../../components/ui/Badge'
import { Banner } from '../../components/ui/Banner'
import { Button } from '../../components/ui/Button'
import { Card, PageHeader } from '../../components/ui/Card'
import { TextField, TextAreaField } from '../../components/ui/Field'
import { Modal, ModalConfirmActions } from '../../components/ui/Modal'
import { RoutineTabs } from './RoutineTabs'
import type { DailyTask } from '../../data/types'
import { localized } from '../../i18n/translations'

interface DraftState {
  id: string | null
  title: string
  timeLabel: string
  notes: string
}

const EMPTY_DRAFT: DraftState = { id: null, title: '', timeLabel: '', notes: '' }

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
  const { t, lang } = useLanguage()
  const { notify } = useToast()
  const { tasks, addTask, updateTask, removeTask } = useAppState()

  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT)
  const [editorOpen, setEditorOpen] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; time?: string }>({})
  const [pendingDelete, setPendingDelete] = useState<DailyTask | null>(null)

  function openEditor(task?: DailyTask) {
    setErrors({})
    setDraft(
      task
        ? { id: task.id, title: task.title, timeLabel: task.timeLabel, notes: task.notes }
        : EMPTY_DRAFT,
    )
    setEditorOpen(true)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: { title?: string; time?: string } = {}
    if (!draft.title.trim()) nextErrors.title = t('rt.errTitle')
    if (!draft.timeLabel.trim()) nextErrors.time = t('rt.errTime')
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const values = {
      title: draft.title.trim(),
      timeLabel: draft.timeLabel.trim(),
      notes: draft.notes.trim(),
      minutes: minutesFromTimeLabel(draft.timeLabel),
      active: true,
    }

    if (draft.id) {
      const existing = tasks.find((task) => task.id === draft.id)
      const title = draft.title.trim()
      updateTask(draft.id, {
        ...values,
        active: existing?.active ?? true,
        // Keep built-in translations only while the caregiver leaves the title as-is;
        // once they type a new title it should show in every language.
        titleByLang: existing && existing.title === title ? existing.titleByLang : undefined,
      })
      notify(t('rt.updatedToast'))
    } else {
      addTask(values)
      notify(t('rt.addedToast'))
    }
    setEditorOpen(false)
  }

  const sorted = tasks.slice().sort((a, b) => a.minutes - b.minutes)

  return (
    <div>
      <PageHeader title={t('rt.tasksTitle')} subtitle={t('rt.tasksDesc')}>
        <Button variant="primary" size="lg" onClick={() => openEditor()}>
          <Plus className="size-6" aria-hidden="true" />
          {t('rt.addTask')}
        </Button>
      </PageHeader>

      <RoutineTabs />

      <div className="flex flex-col gap-6">
        <Banner tone="warning">{t('common.demoBanner')}</Banner>

        <Banner tone="info">{t('rt.recurNote')}</Banner>

        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="info">{t('rt.taskCount', { count: tasks.length })}</Badge>
          <span className="text-[1.02rem] text-muted">{t('common.mockOnly')}</span>
        </div>

        {sorted.length === 0 ? (
          <Banner tone="neutral">{t('rt.empty')}</Banner>
        ) : (
          <ul className="flex flex-col gap-4">
            {sorted.map((task) => (
              <li key={task.id}>
                <Card as="div" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[1.15rem] font-extrabold text-ink">
                      {localized(task.titleByLang, lang, task.title)}
                    </p>
                    <p className="text-[1.05rem] font-bold text-primary">{task.timeLabel}</p>
                    {task.notes && <p className="text-[1.02rem] text-muted">{task.notes}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
                    <Button variant="secondary" size="md" onClick={() => openEditor(task)}>
                      <Pencil className="size-5" aria-hidden="true" />
                      {t('rt.editTask')}
                    </Button>
                    <Button variant="danger" size="md" onClick={() => setPendingDelete(task)}>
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

      <Modal
        open={editorOpen}
        title={draft.id ? t('rt.editTask') : t('rt.addTask')}
        onClose={() => setEditorOpen(false)}
        footer={
          <ModalConfirmActions
            onCancel={() => setEditorOpen(false)}
            onConfirm={() => {
              const form = document.getElementById('task-form') as HTMLFormElement | null
              form?.requestSubmit()
            }}
            confirmLabel={t('common.save')}
          />
        }
      >
        <form id="task-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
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
            onConfirm={() => {
              if (pendingDelete) {
                removeTask(pendingDelete.id)
                notify(t('rt.removedToast'))
              }
              setPendingDelete(null)
            }}
            confirmLabel={t('rt.deleteTask')}
          />
        }
      >
        <p className="text-[1.12rem] leading-relaxed text-ink">
          {t('rt.deleteConfirm', { title: pendingDelete?.title ?? '' })}
        </p>
      </Modal>
    </div>
  )
}
