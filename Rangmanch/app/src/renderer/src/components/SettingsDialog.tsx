import { RefreshCw } from 'lucide-react'
import { useEffect, useState, type JSX } from 'react'
import type { RangmanchBridge } from '../../../preload/index'
import { Button, Dialog, Input } from './ui'

export type ThemePreference = 'system' | 'light' | 'dark'

export interface SettingsDialogProps {
  open: boolean
  theme: ThemePreference
  onSelectTheme?: (theme: ThemePreference) => void
  onToggleTheme: () => void
  onClose: () => void
}

export function SettingsDialog({
  open,
  theme,
  onSelectTheme,
  onToggleTheme,
  onClose
}: SettingsDialogProps): JSX.Element | null {
  const [aiEnabled, setAiEnabled] = useState(false)
  const [address, setAddress] = useState<string | null>(null)
  const [token, setToken] = useState('')
  const [brushKey, setBrushKey] = useState('b')
  const [eraserKey, setEraserKey] = useState('e')
  const [fillKey, setFillKey] = useState('g')
  const [selectionKey, setSelectionKey] = useState('l')

  useEffect(() => {
    if (!open) return
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge) return
    void bridge.getMcpStatus().then((st) => {
      setAiEnabled(st.running)
      setAddress(st.address)
      setToken(st.token)
    })
    void bridge.getSettings?.().then((s) => {
      setBrushKey(s.shortcuts.brush)
      setEraserKey(s.shortcuts.eraser)
      setFillKey(s.shortcuts.fill)
      setSelectionKey(s.shortcuts.selection)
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
              data-active={theme === 'system' ? 'true' : 'false'}
              onClick={() => {
                if (onSelectTheme) onSelectTheme('system')
              }}
            >
              System
            </button>
            <button
              type="button"
              className="rm-chip-btn"
              data-active={theme === 'light' ? 'true' : 'false'}
              onClick={() => {
                if (onSelectTheme) onSelectTheme('light')
                else if (theme !== 'light') onToggleTheme()
              }}
            >
              Light
            </button>
            <button
              type="button"
              className="rm-chip-btn"
              data-active={theme === 'dark' ? 'true' : 'false'}
              onClick={() => {
                if (onSelectTheme) onSelectTheme('dark')
                else if (theme !== 'dark') onToggleTheme()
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

        <div className="rm-field">
          <span className="rm-field-label">Keyboard shortcuts</span>
          <div className="rm-color-grid-3" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            <Input
              label="Brush"
              maxLength={1}
              value={brushKey}
              onChange={(e) => {
                const v = e.target.value.toLowerCase()
                setBrushKey(v)
                const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
                if (v) void bridge?.saveSettings?.({ shortcuts: { brush: v, eraser: eraserKey, fill: fillKey, selection: selectionKey, fitView: '0', play: ' ' } })
              }}
            />
            <Input
              label="Eraser"
              maxLength={1}
              value={eraserKey}
              onChange={(e) => {
                const v = e.target.value.toLowerCase()
                setEraserKey(v)
                const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
                if (v) void bridge?.saveSettings?.({ shortcuts: { brush: brushKey, eraser: v, fill: fillKey, selection: selectionKey, fitView: '0', play: ' ' } })
              }}
            />
            <Input
              label="Fill"
              maxLength={1}
              value={fillKey}
              onChange={(e) => {
                const v = e.target.value.toLowerCase()
                setFillKey(v)
                const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
                if (v) void bridge?.saveSettings?.({ shortcuts: { brush: brushKey, eraser: eraserKey, fill: v, selection: selectionKey, fitView: '0', play: ' ' } })
              }}
            />
            <Input
              label="Select"
              maxLength={1}
              value={selectionKey}
              onChange={(e) => {
                const v = e.target.value.toLowerCase()
                setSelectionKey(v)
                const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
                if (v) void bridge?.saveSettings?.({ shortcuts: { brush: brushKey, eraser: eraserKey, fill: fillKey, selection: v, fitView: '0', play: ' ' } })
              }}
            />
          </div>
        </div>
      </div>
    </Dialog>
  )
}
