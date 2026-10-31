import { NavLink } from 'react-router-dom'
import { CalendarCheck, ClipboardList, House } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import type { TranslationKey } from '../../i18n/translations'

const TABS: { to: string; end?: boolean; icon: typeof House; key: TranslationKey }[] = [
  { to: '/routine', end: true, icon: House, key: 'rt.tabToday' },
  { to: '/routine/tasks', icon: ClipboardList, key: 'rt.tabTasks' },
  { to: '/routine/report', icon: CalendarCheck, key: 'rt.tabReport' },
]

/** Shared sub-navigation for the daily-routine feature. */
export function RoutineTabs() {
  const { t } = useLanguage()
  return (
    <nav aria-label="Daily routine sections" className="mb-6">
      <ul className="flex flex-col gap-2.5 sm:flex-row">
        {TABS.map((tab) => (
          <li key={tab.to} className="sm:flex-1">
            <NavLink
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `flex min-h-14 items-center justify-center gap-2.5 rounded-2xl border-2 px-4 py-3 text-[1.08rem] font-bold transition-colors ${
                  isActive
                    ? 'border-primary bg-primary text-white'
                    : 'border-line bg-surface text-ink hover:bg-primary-soft hover:text-primary-dark'
                }`
              }
            >
              <tab.icon className="size-6" aria-hidden="true" />
              {t(tab.key)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
