import { X } from 'lucide-react'
import { useEffect, type JSX, type ReactNode } from 'react'
import { ToolButton } from './Button'

export interface DialogProps {
  open: boolean
  title: string
  onClose: () => void
  disableClose?: boolean
  footer?: ReactNode
  children: ReactNode
}

export function Dialog({
  open,
  title,
  onClose,
  disableClose = false,
  footer,
  children
}: DialogProps): JSX.Element | null {
  useEffect(() => {
    if (!open || disableClose) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, disableClose, onClose])

  if (!open) {
    return null
  }

  return (
    <div className="rm-modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="rm-modal">
        <header className="rm-modal-header">
          <h2 className="rm-modal-title">{title}</h2>
          <ToolButton
            label="Close"
            icon={<X size={20} />}
            disabled={disableClose}
            onClick={onClose}
          />
        </header>
        <div className="rm-modal-body">{children}</div>
        {footer ? <footer className="rm-modal-footer">{footer}</footer> : null}
      </div>
    </div>
  )
}
