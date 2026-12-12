import { useEffect } from 'react'

import { ScopeLabel } from '@/components/ScopeLabel'

interface PageHeaderProps {
  title: string
  subtitle: string
  scope: string
}

export function PageHeader({ title, subtitle, scope }: PageHeaderProps) {
  useEffect(() => {
    document.title = `${title} | E-Commerce Data Intelligence`
  }, [title])

  return (
    <header className="mb-6 flex flex-col gap-3">
      <ScopeLabel>{scope}</ScopeLabel>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground sm:text-base">
          {subtitle}
        </p>
      </div>
    </header>
  )
}
