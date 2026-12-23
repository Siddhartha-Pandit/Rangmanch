import { AlertTriangle } from 'lucide-react'
import { useState, type JSX } from 'react'
import type { AutosaveMeta } from '../../../main/rgm/storage'
import { Button, Dialog } from './ui'

export interface RecoveryDialogProps {
  autosave: AutosaveMeta | null
  onRestore: (projectId: string) => void
  onDiscard: (projectId: string) => void
}

export function RecoveryDialog({
  autosave,
  onRestore,
  onDiscard
}: RecoveryDialogProps): JSX.Element | null {
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  if (!autosave) {
    return null
  }

  return (
    <Dialog
      open={Boolean(autosave)}
      title="Recover unsaved project"
      onClose={() => setConfirmDiscard(false)}
      disableClose
      footer={
        confirmDiscard ? (
          <>
            <Button variant="secondary" onClick={() => setConfirmDiscard(false)}>
              Back
            </Button>
            <Button
              variant="primary"
              data-testid="confirm-discard-btn"
              onClick={() => {
                setConfirmDiscard(false)
                onDiscard(autosave.projectId)
              }}
            >
              Confirm discard
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="secondary"
              data-testid="discard-autosave-btn"
              onClick={() => setConfirmDiscard(true)}
            >
              Discard
            </Button>
            <Button
              variant="primary"
              data-testid="restore-autosave-btn"
              onClick={() => onRestore(autosave.projectId)}
            >
              Restore
            </Button>
          </>
        )
      }
    >
      <div className="rm-new-form" data-testid="recovery-dialog">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={20} style={{ color: 'var(--rm-primary)' }} />
          <strong>{autosave.projectName}</strong>
        </div>
        <p style={{ margin: 0 }}>
          {confirmDiscard
            ? 'Discard this autosave permanently? Unsaved changes will be lost.'
            : 'An unsaved autosave was found from your previous session.'}
        </p>
        <div className="rm-field">
          <span className="rm-field-label">
            Last saved: {autosave.savedAt ? new Date(autosave.savedAt).toLocaleString() : 'Never saved'}
          </span>
          <span className="rm-field-label">
            Autosaved: {new Date(autosave.autosavedAt).toLocaleString()}
          </span>
        </div>
      </div>
    </Dialog>
  )
}
