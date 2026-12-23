import type { ButtonHTMLAttributes, JSX, ReactNode } from 'react'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost'
  children: ReactNode
}

export function Button({
  variant = 'secondary',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps): JSX.Element {
  return (
    <button type={type} className={`rm-btn rm-btn-${variant} ${className}`.trim()} {...rest}>
      {children}
    </button>
  )
}

export interface ToolButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  shortcut?: string
  active?: boolean
  icon: ReactNode
}

export function ToolButton({
  label,
  shortcut,
  active = false,
  icon,
  className = '',
  type = 'button',
  ...rest
}: ToolButtonProps): JSX.Element {
  const tooltip = shortcut ? `${label} (${shortcut})` : label
  return (
    <button
      type={type}
      title={tooltip}
      aria-label={label}
      aria-pressed={active}
      data-active={active ? 'true' : 'false'}
      className={`rm-tool-btn ${className}`.trim()}
      {...rest}
    >
      {icon}
    </button>
  )
}
