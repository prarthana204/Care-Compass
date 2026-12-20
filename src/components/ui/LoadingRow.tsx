import { LoaderCircle } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'

/** Inline "Loading…" row with a spinner, announced politely to screen readers. */
export function LoadingRow() {
  const { t } = useLanguage()
  return (
    <p
      className="flex items-center gap-2.5 text-[1.1rem] font-bold text-muted"
      role="status"
      aria-live="polite"
    >
      <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
      {t('common.loading')}
    </p>
  )
}
