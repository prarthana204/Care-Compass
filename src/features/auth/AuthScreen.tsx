import type { ReactNode } from 'react'
import { HeartHandshake } from 'lucide-react'
import { APP_NAME, APP_WORKING_LABEL } from '../../config/app'
import { Card } from '../../components/ui/Card'

/**
 * Shared chrome for the sign-in and registration screens (Phase 3 Stage 0):
 * app identity header + one centered card, using the existing design system.
 * These screens sit outside the app shell — there is no navigation until
 * the user is authenticated.
 */
export function AuthScreen({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-8">
      <div className="w-full max-w-lg">
        <div className="flex items-center gap-3 px-1">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-white">
            <HeartHandshake className="size-7" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-[1.3rem] font-extrabold text-ink">{APP_NAME}</span>
            <span className="text-[0.92rem] font-semibold text-muted">{APP_WORKING_LABEL}</span>
          </span>
        </div>

        <Card className="mt-6">
          <h1 className="text-[1.7rem] leading-tight font-extrabold text-ink sm:text-[2rem]">
            {title}
          </h1>
          <p className="mt-2 text-[1.08rem] leading-relaxed text-muted">{subtitle}</p>
          <div className="mt-5">{children}</div>
          <div className="mt-5 border-t border-line pt-4 text-center text-[1.05rem] font-medium text-muted">
            {footer}
          </div>
        </Card>
      </div>
    </div>
  )
}
