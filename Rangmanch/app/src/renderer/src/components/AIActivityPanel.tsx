import { Pause, Play, PowerOff, Square, Undo2 } from 'lucide-react'
import type { JSX } from 'react'
import type { McpActionLogEntry } from '../../../main/mcp/server'
import { Button, Panel, ToolButton } from './ui'

export interface AIActivityPanelProps {
  connected: boolean
  paused: boolean
  logs: McpActionLogEntry[]
  onTogglePause: () => void
  onStopAi: () => void
  onUndoAi: () => void
  onDisconnect: () => void
}

export function AIActivityPanel({
  connected,
  paused,
  logs,
  onTogglePause,
  onStopAi,
  onUndoAi,
  onDisconnect
}: AIActivityPanelProps): JSX.Element {
  return (
    <Panel title="AI Activity">
      <div className="rm-new-form" data-testid="ai-activity-panel">
        <span className="rm-field-label">
          Status: {connected ? (paused ? 'Paused' : 'Connected') : 'Off'}
        </span>

        <div className="rm-chip-row">
          <ToolButton
            label={paused ? 'Resume AI' : 'Pause AI'}
            active={paused}
            icon={paused ? <Play size={18} /> : <Pause size={18} />}
            onClick={onTogglePause}
          />
          <ToolButton label="Stop AI" icon={<Square size={18} />} onClick={onStopAi} />
          <ToolButton label="Undo AI action" icon={<Undo2 size={18} />} onClick={onUndoAi} />
          <Button variant="secondary" onClick={onDisconnect}>
            <PowerOff size={16} />
            Disconnect
          </Button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '280px', overflow: 'auto' }}>
          {logs.length === 0 ? (
            <span className="rm-empty-hint">No AI actions yet</span>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                style={{
                  fontSize: '12px',
                  padding: '4px 6px',
                  border: '1px solid var(--rm-border)',
                  borderRadius: '4px'
                }}
              >
                <strong>{entry.tool}</strong> · {entry.summary}
              </div>
            ))
          )}
        </div>
      </div>
    </Panel>
  )
}
