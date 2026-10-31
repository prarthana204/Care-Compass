import type { ReactNode } from 'react'
import { CircleCheckBig, Info, ShieldAlert, TriangleAlert } from 'lucide-react'
import type { Tone } from './Badge'

const styles: Record<Tone, { wrapper: string; icon: typeof Info; text: string }> = {
  neutral: {
    wrapper: 'border-line bg-canvas',
    icon: Info,
    text: 'text-ink',
  },
  info: {
    wrapper: 'border-[#9cc4e8] bg-primary-soft',
    icon: Info,
    text: 'text-primary-dark',
  },
  success: {
    wrapper: 'border-[#9ed3b8] bg-success-soft',
    icon: CircleCheckBig,
    text: 'text-success',
  },
  warning: {
    wrapper: 'border-[#e6c48a] bg-warning-soft',
    icon: TriangleAlert,
    text: 'text-[#6f4200]',
  },
  danger: {
    wrapper: 'border-[#eaa9ab] bg-danger-soft',
    icon: ShieldAlert,
    text: 'text-danger',
  },
}

export function Banner({
  tone = 'info',
  title,
  children,
  className = '',
}: {
  tone?: Tone
  title?: string
  children: ReactNode
  className?: string
}) {
  const style = styles[tone]
  const Icon = style.icon
  return (
    <div
      className={`flex items-start gap-3.5 rounded-2xl border-2 px-4 py-4 sm:px-5 ${style.wrapper} ${className}`}
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'note'}
    >
      <Icon className={`mt-0.5 size-6 shrink-0 sm:size-7 ${style.text}`} aria-hidden="true" />
      <div className={`text-[1.05rem] leading-relaxed sm:text-[1.1rem] ${style.text}`}>
        {title && <p className="font-extrabold">{title}</p>}
        <div className={title ? 'mt-1 font-medium' : 'font-medium'}>{children}</div>
      </div>
    </div>
  )
}
