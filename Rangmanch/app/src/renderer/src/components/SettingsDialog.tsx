import { RefreshCw } from 'lucide-react'
import { useEffect, useState, type JSX } from 'react'
import type { RangmanchBridge } from '../../../preload/index'
import {
  DEFAULT_SHORTCUT_LIST,
  DEFAULT_SHORTCUT_MAP,
  findDuplicateShortcuts,
  normalizeCombo
} from '../../../shared/shortcuts'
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
  const [customShortcuts, setCustomShortcuts] = useState<Record<string, string>>(DEFAULT_SHORTCUT_MAP)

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
      setCustomShortcuts({ ...DEFAULT_SHORTCUT_MAP, ...(s.customShortcuts ?? {}) })
    })
  }, [open])

  const duplicateMap = findDuplicateShortcuts(customShortcuts)
  const hasDuplicates = Object.keys(duplicateMap).length > 0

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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="rm-field-label">Keyboard shortcuts</span>
            <Button
              variant="secondary"
              onClick={() => {
                setCustomShortcuts(DEFAULT_SHORTCUT_MAP)
                setBrushKey('b')
                setEraserKey('e')
                setFillKey('g')
                setSelectionKey('l')
                const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
                void bridge?.saveSettings?.({
                  customShortcuts: DEFAULT_SHORTCUT_MAP,
                  shortcuts: { brush: 'b', eraser: 'e', fill: 'g', selection: 'l', fitView: '0', play: ' ' }
                })
              }}
            >
              Reset defaults
            </Button>
          </div>
          {hasDuplicates ? (
            <div className="rm-field-error" role="alert" data-testid="shortcut-duplicate-warning">
              Duplicate shortcut(s): {Object.keys(duplicateMap).join(', ')}
            </div>
          ) : null}
          <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {DEFAULT_SHORTCUT_LIST.map((item) => {
              const val = customShortcuts[item.id] ?? item.combo
              const isDup = Boolean(duplicateMap[normalizeCombo(val)])
              return (
                <div
                  key={item.id}
                  style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '8px', alignItems: 'center' }}
                >
                  <span style={{ fontSize: '12px' }}>
                    {item.category}: {item.label}
                  </span>
                  <input
                    className="rm-input"
                    aria-label={`${item.label} shortcut`}
                    value={val}
                    style={isDup ? { borderColor: 'var(--rm-primary)' } : undefined}
                    onChange={(e) => {
                      const nextVal = e.target.value
                      const nextMap = { ...customShortcuts, [item.id]: nextVal }
                      setCustomShortcuts(nextMap)
                      const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
                      void bridge?.saveSettings?.({
                        customShortcuts: nextMap,
                        shortcuts: {
                          brush: (nextMap['tool.brush'] ?? brushKey).toLowerCase(),
                          eraser: (nextMap['tool.eraser'] ?? eraserKey).toLowerCase(),
                          fill: (nextMap['tool.fill'] ?? fillKey).toLowerCase(),
                          selection: (nextMap['tool.selection'] ?? selectionKey).toLowerCase(),
                          fitView: '0',
                          play: ' '
                        }
                      })
                    }}
                  />
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </Dialog>
  )
}
