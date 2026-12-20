import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  CalendarDays,
  HeartHandshake,
  House,
  ListChecks,
  LogOut,
  MessageCircleHeart,
  ShieldAlert,
  UserRound,
} from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useAuth } from '../../auth/AuthContext'
import { APP_NAME, APP_WORKING_LABEL } from '../../config/app'
import { LanguageSwitcher } from './LanguageSwitcher'
import { buttonStyles } from '../ui/buttonStyles'
import type { TranslationKey } from '../../i18n/translations'

interface NavItem {
  to: string
  end?: boolean
  icon: typeof House
  labelKey: TranslationKey
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', end: true, icon: House, labelKey: 'nav.dashboard' },
  { to: '/appointments', icon: CalendarDays, labelKey: 'nav.appointments' },
  { to: '/routine', icon: ListChecks, labelKey: 'nav.routine' },
  { to: '/companion/talk', icon: MessageCircleHeart, labelKey: 'nav.talk' },
]

function navClass(isActive: boolean, compact: boolean): string {
  if (compact) {
    // min-w-0 lets each tab shrink below its label width so all four fit at 320px.
    return `flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-center ${
      isActive ? 'text-primary' : 'text-muted'
    }`
  }
  return [
    'inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 py-2 text-[1.05rem] font-bold transition-colors',
    isActive
      ? 'border-primary-soft bg-primary-soft text-primary-dark'
      : 'text-ink hover:bg-canvas hover:text-primary-dark',
  ].join(' ')
}

export function AppShell() {
  const { t } = useLanguage()
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  // Screens backed by real API writes/reads (Stage 0: /profiles, Stage 1:
  // /appointments/setup, Stage 2: /routine and /routine/tasks, Stage 3:
  // /routine/report) — the "nothing is saved online" demo note would be
  // false there, so it only shows on the mock/demo screens (the sample
  // report section carries its own demo banner instead).
  // Later stages will revisit this per live screen.
  const isLiveScreen =
    pathname === '/profiles' ||
    pathname === '/appointments/setup' ||
    pathname === '/routine' ||
    pathname === '/routine/tasks' ||
    pathname === '/routine/report'

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <a
        href="#main-content"
        className="sr-only rounded-b-xl bg-primary px-4 py-3 text-[1.05rem] font-bold text-white focus:not-sr-only focus:absolute focus:top-0 focus:left-0 focus:z-50"
      >
        {t('common.skipToContent')}
      </a>

      <header className="sticky top-0 z-30 border-b-2 border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <NavLink to="/" className="flex items-center gap-3 rounded-xl focus-visible:outline-[3px]">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-primary text-white sm:size-12">
              <HeartHandshake className="size-7" aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-[1.15rem] font-extrabold text-ink sm:text-[1.3rem]">
                {APP_NAME}
              </span>
              <span className="text-[0.92rem] font-semibold text-muted">
                {APP_WORKING_LABEL}
              </span>
            </span>
          </NavLink>

          <div className="ml-auto flex items-center gap-2.5 sm:gap-3">
            {user && (
              <>
                <NavLink
                  to="/profiles"
                  className={buttonStyles('ghost', 'md', 'shrink-0')}
                  aria-label={t('nav.profiles')}
                >
                  <UserRound className="size-5" aria-hidden="true" />
                  <span className="hidden max-w-36 truncate xl:inline">{user.name}</span>
                </NavLink>
                <button
                  type="button"
                  onClick={logout}
                  className={buttonStyles('secondary', 'md', 'shrink-0')}
                  aria-label={t('auth.logout')}
                >
                  <LogOut className="size-5" aria-hidden="true" />
                  <span className="hidden lg:inline">{t('auth.logout')}</span>
                </button>
              </>
            )}
            <div className="hidden sm:block">
              <LanguageSwitcher compact />
            </div>
            <NavLink
              to="/companion/help"
              className={buttonStyles('danger', 'md', 'shrink-0')}
              aria-label={t('nav.help')}
            >
              <ShieldAlert className="size-5" aria-hidden="true" />
              <span className="hidden lg:inline">{t('nav.help')}</span>
            </NavLink>
          </div>
        </div>

        <nav aria-label="Main" className="hidden border-t border-line md:block">
          <ul className="mx-auto flex max-w-6xl gap-2 px-6 py-2.5">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className={({ isActive }) => navClass(isActive, false)}>
                  <item.icon className="size-5" aria-hidden="true" />
                  {t(item.labelKey)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-32 sm:px-6 md:py-9 md:pb-12">
        <Outlet />
      </main>

      <footer className="border-t-2 border-line bg-surface pb-24 md:pb-0">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-xl">
              <p className="text-[1.05rem] font-bold text-ink">{APP_NAME}</p>
              {!isLiveScreen && (
                <p className="mt-1 text-[1rem] leading-relaxed text-muted">
                  {t('common.demoBanner')}
                </p>
              )}
            </div>
            <div className="sm:w-72">
              <LanguageSwitcher />
            </div>
          </div>
        </div>
      </footer>

      <nav
        aria-label="Main (mobile)"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t-2 border-line bg-surface md:hidden"
      >
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => navClass(isActive, true)}
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex size-9 items-center justify-center rounded-xl ${
                    isActive ? 'bg-primary-soft text-primary-dark' : ''
                  }`}
                >
                  <item.icon className="size-6" aria-hidden="true" />
                </span>
                <span className="w-full text-center text-[0.85rem] leading-tight font-bold break-words">
                  {t(item.labelKey)}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
