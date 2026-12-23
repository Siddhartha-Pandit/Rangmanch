import { useMemo, useState, type JSX } from 'react'
import {
  BUILTIN_BRUSHES,
  getBrushGroups,
  sampleBrushStamps
} from '../../../shared/brushes'
import type { Brush, StrokePoint } from '../../../shared/schema'
import { Card, Input, Panel } from './ui'
import './BrushLibraryPanel.css'

export interface BrushLibraryPanelProps {
  activeBrushId: string
  onSelectBrush: (brushId: string) => void
}

const PREVIEW_POINTS: StrokePoint[] = [
  { x: 10, y: 18, pressure: 0.25, tiltX: 0, tiltY: 0, time: 0 },
  { x: 55, y: 8, pressure: 0.65, tiltX: 0, tiltY: 0, time: 10 },
  { x: 110, y: 18, pressure: 0.9, tiltX: 0, tiltY: 0, time: 20 },
  { x: 165, y: 10, pressure: 0.45, tiltX: 0, tiltY: 0, time: 30 }
]

function BrushPreviewStroke({ brush }: { brush: Brush }): JSX.Element {
  const stamps = useMemo(
    () => sampleBrushStamps(PREVIEW_POINTS, brush, 9, 1, 7),
    [brush]
  )

  return (
    <svg className="rm-brush-preview" viewBox="0 0 180 26" aria-hidden="true">
      {stamps.map((s, idx) => (
        <circle
          key={idx}
          cx={s.x}
          cy={s.y}
          r={Math.max(1, s.radius)}
          fill="currentColor"
          fillOpacity={s.opacity}
        />
      ))}
    </svg>
  )
}

export function BrushLibraryPanel({
  activeBrushId,
  onSelectBrush
}: BrushLibraryPanelProps): JSX.Element {
  const groups = useMemo(() => ['All', ...getBrushGroups(BUILTIN_BRUSHES)], [])
  const [search, setSearch] = useState('')
  const [selectedGroup, setSelectedGroup] = useState('All')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return BUILTIN_BRUSHES.filter((b) => {
      if (selectedGroup !== 'All' && b.group !== selectedGroup) return false
      if (q && !b.name.toLowerCase().includes(q) && !b.group.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [search, selectedGroup])

  return (
    <Panel title="Brushes">
      <div className="rm-brush-lib" data-testid="brush-library-panel">
        <Input
          label="Search brushes"
          placeholder="Search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          data-testid="brush-search-input"
        />

        <div className="rm-brush-groups" role="tablist" aria-label="Brush groups">
          {groups.map((group) => (
            <button
              key={group}
              type="button"
              className="rm-chip-btn"
              data-active={selectedGroup === group ? 'true' : 'false'}
              onClick={() => setSelectedGroup(group)}
            >
              {group}
            </button>
          ))}
        </div>

        <div className="rm-brush-list">
          {filtered.map((brush) => (
            <Card
              key={brush.id}
              selected={brush.id === activeBrushId}
              className="rm-brush-card"
              data-testid={`brush-card-${brush.id}`}
              onClick={() => onSelectBrush(brush.id)}
            >
              <span className="rm-brush-name">
                {brush.name} · <span className="rm-empty-hint">{brush.group}</span>
              </span>
              <BrushPreviewStroke brush={brush} />
            </Card>
          ))}
        </div>
      </div>
    </Panel>
  )
}
