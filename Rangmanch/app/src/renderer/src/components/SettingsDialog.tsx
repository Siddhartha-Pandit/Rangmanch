import { RefreshCw } from 'lucide-react'
import { useEffect, useState, type JSX } from 'react'
import type { RangmanchBridge } from '../../../preload/index'
import type { ThemeMode } from '../theme/tokens'
import { Button, Dialog, Input } from './ui'

export interface SettingsDialogProps {
  open: boolean
  theme: ThemeMode
  onToggleTheme: () => void
  onClose: () => void
}

export function SettingsDialog({
  open,
  theme,
  onToggleTheme,
  onClose
}: SettingsDialogProps): JSX.Element | null {
  const [aiEnabled, setAiEnabled] = useState(false)
  const [address, setAddress] = useState<string | null>(null)
  const [token, setToken] = useState('')

  useEffect(() => {
    if (!open) return
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge) return
    void bridge.getMcpStatus().then((st) => {
      setAiEnabled(st.running)
      setAddress(st.address)
      setToken(st.token)
    })
  }, [open])

  if (!open) return null

  const handleToggleAi = async (): Promise<void> => {
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge) return
    const next = await bridge.toggleMcp(!aiEnabled)
    setAiEnabled(next.running)
    setAddress(next.address)
    setToken(next.token)
  }

  const handleRotateToken = async (): Promise<void> => {
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge) return
    const res = await bridge.rotateMcpToken()
    setToken(res.token)
  }

  return (
    <Dialog
      open={open}
      title="Settings"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="rm-new-form" data-testid="settings-dialog">
        <div className="rm-field">
          <span className="rm-field-label">Theme</span>
          <div className="rm-chip-row">
            <button
              type="button"
              className="rm-chip-btn"
              data-active={theme === 'light' ? 'true' : 'false'}
              onClick={() => {
                if (theme !== 'light') onToggleTheme()
              }}
            >
              Light
            </button>
            <button
              type="button"
              className="rm-chip-btn"
              data-active={theme === 'dark' ? 'true' : 'false'}
              onClick={() => {
                if (theme !== 'dark') onToggleTheme()
              }}
            >
              Dark
            </button>
          </div>
        </div>

        <div className="rm-field">
          <span className="rm-field-label">AI connection (MCP on 127.0.0.1)</span>
          <div className="rm-chip-row">
            <Button
              variant={aiEnabled ? 'primary' : 'secondary'}
              data-testid="mcp-toggle-btn"
              onClick={() => void handleToggleAi()}
            >
              {aiEnabled ? 'MCP Server: On' : 'MCP Server: Off'}
            </Button>
            <Button variant="secondary" onClick={() => void handleRotateToken()}>
              <RefreshCw size={16} />
              New token
            </Button>
          </div>
        </div>

        <Input label="Server address" readOnly value={address ?? 'Off (127.0.0.1)'} />
        <Input label="Local access token" readOnly value={token} />
      </div>
    </Dialog>
  )
}
