import type { ReactNode } from 'react'

export function Card({
  children,
  className = '',
  as: Tag = 'section',
}: {
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article'
}) {
  return (
    <Tag
      className={`rounded-3xl border-2 border-line bg-surface p-5 shadow-sm sm:p-7 ${className}`}
    >
      {children}
    </Tag>
  )
}

export function CardTitle({
  children,
  id,
  className = '',
}: {
  children: ReactNode
  id?: string
  className?: string
}) {
  return (
    <h2 id={id} className={`text-[1.4rem] leading-tight font-bold text-ink sm:text-[1.6rem] ${className}`}>
      {children}
    </h2>
  )
}

export function CardText({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`text-[1.08rem] leading-relaxed text-muted ${className}`}>{children}</p>
}

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <h1 className="text-[1.9rem] leading-tight font-extrabold text-ink sm:text-[2.3rem]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-2 text-[1.1rem] leading-relaxed text-muted sm:text-[1.18rem]">
              {subtitle}
            </p>
          )}
        </div>
        {children && <div className="flex flex-wrap gap-3">{children}</div>}
      </div>
    </header>
  )
}
