export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'success' | 'ghost'
export type ButtonSize = 'md' | 'lg' | 'xl'

const base =
  'inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 font-bold ' +
  'transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary ' +
  'disabled:cursor-not-allowed disabled:opacity-55'

const variants: Record<ButtonVariant, string> = {
  primary: 'border-primary bg-primary text-white hover:bg-primary-dark active:bg-primary-dark',
  secondary:
    'border-primary bg-surface text-primary hover:bg-primary-soft active:bg-primary-soft',
  danger: 'border-danger bg-danger text-white hover:bg-[#87181d] active:bg-[#87181d]',
  success: 'border-success bg-success text-white hover:bg-[#0f5133] active:bg-[#0f5133]',
  ghost: 'border-transparent bg-transparent text-primary hover:bg-primary-soft active:bg-primary-soft',
}

const sizes: Record<ButtonSize, string> = {
  md: 'min-h-12 px-5 py-2.5 text-[1.05rem]',
  lg: 'min-h-14 px-7 py-3.5 text-[1.15rem]',
  xl: 'min-h-16 px-8 py-4 text-[1.25rem]',
}

/** Shared class builder so react-router <Link> elements can look like buttons. */
export function buttonStyles(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'lg',
  className = '',
): string {
  return [base, variants[variant], sizes[size], className].filter(Boolean).join(' ')
}
