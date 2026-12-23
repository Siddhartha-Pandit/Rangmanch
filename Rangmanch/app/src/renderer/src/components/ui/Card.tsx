import type { ButtonHTMLAttributes, JSX, ReactNode } from 'react'

export interface CardProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean
  children: ReactNode
}

export function Card({
  selected = false,
  className = '',
  children,
  ...rest
}: CardProps): JSX.Element {
  return (
    <button
      type="button"
      data-selected={selected ? 'true' : 'false'}
      className={`rm-card ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  )
}
