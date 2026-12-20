import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button } from './Button'

interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

/** Simple accessible dialog: Escape closes, backdrop click closes, focus moves inside. */
export function Modal({ open, title, onClose, children, footer }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = 'modal-title'

  // The dialog must run its focus effect exactly once per open/close cycle.
  // Callers pass inline `onClose` arrows (a new identity on every render),
  // so the effect reads the latest callback through a ref instead of listing
  // it as a dependency — otherwise every parent re-render (e.g. one keystroke
  // in a form inside the dialog) re-runs the effect and yanks focus out of
  // the input the user is typing in.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    // Prefer the first form control so typing can start immediately; fall
    // back to the first focusable element for confirm-only dialogs.
    const focusTarget =
      panelRef.current?.querySelector<HTMLElement>('input, select, textarea') ??
      panelRef.current?.querySelector<HTMLElement>('button, [href]')
    focusTarget?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      // With `[open]` as the only dependency this cleanup runs only when the
      // dialog actually closes (or unmounts), restoring focus to whatever
      // opened it — never mid-typing.
      previous?.focus()
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/50 p-3 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border-2 border-line bg-surface p-5 shadow-2xl sm:p-7"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-[1.4rem] font-extrabold text-ink sm:text-[1.6rem]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border-2 border-line p-2 text-muted hover:bg-canvas hover:text-ink"
            aria-label="Close dialog"
          >
            <X className="size-6" aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-col gap-5">{children}</div>
        {footer && <div className="mt-6 flex flex-wrap justify-end gap-3">{footer}</div>}
      </div>
    </div>
  )
}

export function ModalConfirmActions({
  onCancel,
  onConfirm,
  confirmLabel,
  variant = 'primary',
}: {
  onCancel: () => void
  onConfirm: () => void
  confirmLabel: string
  variant?: 'primary' | 'danger'
}) {
  return (
    <>
      <Button variant="secondary" size="lg" onClick={onCancel}>
        Cancel
      </Button>
      <Button variant={variant} size="lg" onClick={onConfirm}>
        {confirmLabel}
      </Button>
    </>
  )
}
