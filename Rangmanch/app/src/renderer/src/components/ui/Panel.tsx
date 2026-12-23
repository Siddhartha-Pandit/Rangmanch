import type { JSX, ReactNode } from 'react'

export interface PanelProps {
  title: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}

export function Panel({ title, actions, children, className = '' }: PanelProps): JSX.Element {
  return (
    <section className={`rm-panel ${className}`.trim()} aria-label={title}>
      <header className="rm-panel-header">
        <h2 className="rm-panel-title">{title}</h2>
        {actions ? <div>{actions}</div> : null}
      </header>
      <div className="rm-panel-body">{children}</div>
    </section>
  )
}
