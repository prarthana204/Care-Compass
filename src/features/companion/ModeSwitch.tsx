import { Link } from 'react-router-dom'
import { MessageCircleHeart, ShieldAlert } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'

/**
 * The two companion modes are deliberately separate and visually distinct:
 * a calm blue "talk" mode and a red, safety-first "help" mode.
 */
export function ModeSwitch({ active }: { active: 'talk' | 'help' }) {
  const { t } = useLanguage()

  const modes = [
    {
      key: 'talk' as const,
      to: '/companion/talk',
      icon: MessageCircleHeart,
      title: t('cp.modeTalk'),
      desc: t('cp.modeTalkDesc'),
      activeClass: 'border-primary bg-primary-soft text-primary-dark',
      idleClass: 'border-line bg-surface text-ink hover:border-primary hover:bg-primary-soft',
      iconClass: 'bg-primary text-white',
    },
    {
      key: 'help' as const,
      to: '/companion/help',
      icon: ShieldAlert,
      title: t('cp.modeHelp'),
      desc: t('cp.modeHelpDesc'),
      activeClass: 'border-danger bg-danger-soft text-danger',
      idleClass: 'border-line bg-surface text-ink hover:border-danger hover:bg-danger-soft',
      iconClass: 'bg-danger text-white',
    },
  ]

  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-2" role="group" aria-label={t('cp.title')}>
      {modes.map((mode) => {
        const isActive = mode.key === active
        return (
          <Link
            key={mode.key}
            to={mode.to}
            aria-current={isActive ? 'page' : undefined}
            className={`flex items-start gap-3.5 rounded-3xl border-2 p-4 transition-colors sm:p-5 ${isActive ? mode.activeClass : mode.idleClass}`}
          >
            <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${mode.iconClass}`}>
              <mode.icon className="size-7" aria-hidden="true" />
            </span>
            <span className="flex flex-col gap-1">
              <span className="flex items-center gap-2 text-[1.2rem] font-extrabold">
                {mode.title}
                {isActive && <span className="text-[0.9rem] font-bold opacity-80">●</span>}
              </span>
              <span className="text-[1rem] leading-snug opacity-90">{mode.desc}</span>
            </span>
          </Link>
        )
      })}
    </div>
  )
}
