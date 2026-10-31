import { LANGUAGE_OPTIONS, LANGUAGE_NAMES } from '../../i18n/translations'
import { useLanguage } from '../../i18n/LanguageContext'
import { Languages } from 'lucide-react'

/** Big, tap-friendly language switcher — English, हिन्दी, বাংলা. */
export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLanguage()

  return (
    <div className="flex flex-col gap-1.5">
      {!compact && (
        <span className="flex items-center gap-1.5 text-[0.95rem] font-bold text-muted">
          <Languages className="size-4" aria-hidden="true" />
          Language
        </span>
      )}
      <div
        role="group"
        aria-label="Interface language"
        className="flex overflow-hidden rounded-2xl border-2 border-line bg-surface"
      >
        {LANGUAGE_OPTIONS.map((option) => {
          const active = option.code === lang
          return (
            <button
              key={option.code}
              type="button"
              lang={option.code}
              onClick={() => setLang(option.code)}
              aria-pressed={active}
              className={`min-h-12 flex-1 border-line px-3.5 py-2 text-[1.02rem] font-bold transition-colors [&:not(:last-child)]:border-r-2 ${
                active
                  ? 'bg-primary text-white'
                  : 'bg-surface text-ink hover:bg-primary-soft hover:text-primary-dark'
              }`}
            >
              {LANGUAGE_NAMES[option.code]}
              <span className="sr-only"> interface</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
