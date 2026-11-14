import type { ReactNode } from 'react'

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

const tones: Record<Tone, string> = {
  neutral: 'border-line bg-canvas text-muted',
  info: 'border-[#9cc4e8] bg-primary-soft text-primary-dark',
  success: 'border-[#9ed3b8] bg-success-soft text-success',
  warning: 'border-[#e6c48a] bg-warning-soft text-warning',
  danger: 'border-[#eaa9ab] bg-danger-soft text-danger',
}

export function Badge({
  tone = 'neutral',
  children,
  className = '',
  wrap = false,
}: {
  tone?: Tone
  children: ReactNode
  className?: string
  /** Let long badge text wrap on narrow screens (default: single line). */
  wrap?: boolean
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1 text-[0.95rem] font-bold ${
        wrap ? 'whitespace-normal text-left' : 'whitespace-nowrap'
      } ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

/** Honest label for anything that only pretends to act in this phase. */
export function SimulatedPill({ label = 'Simulated' }: { label?: string }) {
  return (
    <Badge tone="warning" className="uppercase tracking-wide">
      {label}
    </Badge>
  )
}
