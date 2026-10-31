import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { Info, X } from 'lucide-react'

interface ToastContextValue {
  notify: (message: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

let toastCounter = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null)

  const notify = useCallback((next: string) => {
    toastCounter += 1
    const id = toastCounter
    setMessage(next)
    window.setTimeout(() => {
      setMessage((current) => {
        // Only clear if this toast is still the visible one.
        if (current === null) return current
        return null
      })
      void id
    }, 4500)
  }, [])

  const value = useMemo(() => ({ notify }), [notify])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 print:hidden"
        aria-live="polite"
        role="status"
      >
        {message && (
          <div className="pointer-events-auto flex max-w-xl items-start gap-3 rounded-2xl border-2 border-primary-dark bg-surface px-5 py-4 shadow-xl">
            <Info className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
            <p className="text-[1.05rem] leading-snug font-semibold text-ink">{message}</p>
            <button
              type="button"
              onClick={() => setMessage(null)}
              className="rounded-lg p-1 text-muted hover:bg-canvas hover:text-ink"
              aria-label="Dismiss message"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

// oxlint-disable-next-line react/only-export-components -- context hook belongs with its provider
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
