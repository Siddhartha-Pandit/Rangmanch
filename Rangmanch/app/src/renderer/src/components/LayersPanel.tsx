import {
  Copy,
  Eye,
  EyeOff,
  Film,
  Folder,
  Image as ImageIcon,
  Layers,
  Lock,
  Merge,
  Music,
  PenTool,
  Plus,
  Scissors,
  Trash2,
  Unlock
} from 'lucide-react'
import { useState, type JSX } from 'react'
import type { BlendMode, Layer, Project } from '../../../shared/schema'
import { Panel, SliderWithInput, ToolButton } from './ui'
import './LayersPanel.css'

const BLEND_MODES: BlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'soft-light',
  'hard-light'
]

export interface LayersPanelProps {
  project: Project
  activeLayerId: string
  onSelectLayer: (layerId: string) => void
  onCommand: (command: unknown) => { ok: boolean; error?: string }
}

function LayerTypeIcon({ type }: { type: Layer['type'] }): JSX.Element {
  switch (type) {
    case 'drawing':
      return <PenTool size={16} />
    case 'image':
      return <ImageIcon size={16} />
    case 'video':
      return <Film size={16} />
    case 'audio':
      return <Music size={16} />
    case 'group':
      return <Folder size={16} />
  }
}

export function LayersPanel({
  project,
  activeLayerId,
  onSelectLayer,
  onCommand
}: LayersPanelProps): JSX.Element {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const activeLayer = project.layers[activeLayerId]
  const displayOrder = [...project.layerOrder].reverse()

  const run = (cmd: unknown): void => {
    const res = onCommand(cmd)
    if (!res.ok && res.error) {
      setErrorMsg(res.error)
    } else {
      setErrorMsg(null)
    }
  }

  const activeIndex = project.layerOrder.indexOf(activeLayerId)
  const belowLayerId = activeIndex > 0 ? project.layerOrder[activeIndex - 1] : undefined

  const handleAddLayer = (): void => {
    const newId = globalThis.crypto.randomUUID()
    const count = Object.keys(project.layers).length + 1
    run({
      type: 'layer.add',
      payload: { id: newId, name: `Layer ${count}`, layerType: 'drawing', parentId: null }
    })
    onSelectLayer(newId)
  }

  const handleDuplicate = (): void => {
    if (!activeLayer) return
    const newId = globalThis.crypto.randomUUID()
    const res = onCommand({
      type: 'layer.duplicate',
      payload: { layerId: activeLayer.id, newLayerId: newId }
    })
    if (res.ok) {
      setErrorMsg(null)
      onSelectLayer(newId)
    } else if (res.error) {
      setErrorMsg(res.error)
    }
  }

  const handleDeleteById = (layerId: string): void => {
    const res = onCommand({
      type: 'layer.delete',
      payload: { layerId }
    })
    if (res.ok) {
      setErrorMsg(null)
      if (layerId === activeLayerId) {
        const remaining = project.layerOrder.filter((id) => id !== layerId)
        if (remaining[0]) onSelectLayer(remaining[0])
      }
    } else if (res.error) {
      setErrorMsg(res.error)
    }
  }

  const handleDelete = (): void => {
    if (!activeLayer) return
    handleDeleteById(activeLayer.id)
  }

  return (
    <Panel
      title="Layers"
      actions={
        <ToolButton
          label="Add layer"
          data-testid="add-layer-btn"
          icon={<Plus size={20} />}
          onClick={handleAddLayer}
        />
      }
    >
      <div className="rm-layers-panel" data-testid="layers-panel">
        {activeLayer ? (
          <div className="rm-layers-controls">
            <select
              aria-label="Blend mode"
              className="rm-select"
              value={activeLayer.blendMode}
              disabled={activeLayer.locked}
              onChange={(e) =>
                run({
                  type: 'layer.update',
                  payload: { layerId: activeLayer.id, blendMode: e.target.value }
                })
              }
            >
              {BLEND_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
            <SliderWithInput
              label="Opacity"
              value={Math.round(activeLayer.opacity * 100)}
              min={0}
              max={100}
              unit="%"
              onChange={(val) =>
                run({
                  type: 'layer.update',
                  payload: { layerId: activeLayer.id, opacity: val / 100 }
                })
              }
            />
          </div>
        ) : null}

        {errorMsg ? (
          <span className="rm-field-error" role="alert">
            {errorMsg}
          </span>
        ) : null}

        <div className="rm-layer-list">
          {displayOrder.map((layerId) => {
            const layer = project.layers[layerId]
            if (!layer) return null
            const isActive = layer.id === activeLayerId

            return (
              <div
                key={layer.id}
                className="rm-layer-row"
                data-active={isActive ? 'true' : 'false'}
                data-child={layer.parentId ? 'true' : 'false'}
                data-testid={`layer-row-${layer.name}`}
                draggable
                onDragStart={() => setDraggedId(layer.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedId && draggedId !== layer.id) {
                    const toIndex = project.layerOrder.indexOf(layer.id)
                    run({
                      type: 'layer.reorder',
                      payload: { layerId: draggedId, toIndex }
                    })
                  }
                  setDraggedId(null)
                }}
                onClick={() => onSelectLayer(layer.id)}
              >
                <LayerTypeIcon type={layer.type} />
                {editingId === layer.id ? (
                  <input
                    className="rm-input"
                    style={{ height: '24px', flex: 1 }}
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onBlur={() => {
                      const trimmed = editName.trim()
                      if (trimmed && trimmed !== layer.name) {
                        run({
                          type: 'layer.rename',
                          payload: { layerId: layer.id, name: trimmed }
                        })
                      }
                      setEditingId(null)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        (e.target as HTMLInputElement).blur()
                      } else if (e.key === 'Escape') {
                        setEditingId(null)
                      }
                    }}
                  />
                ) : (
                  <span
                    className="rm-layer-name"
                    onDoubleClick={() => {
                      setEditingId(layer.id)
                      setEditName(layer.name)
                    }}
                  >
                    {layer.name}
                  </span>
                )}

                <ToolButton
                  label="Clip layer"
                  active={layer.clipped}
                  icon={<Scissors size={16} />}
                  onClick={(e) => {
                    e.stopPropagation()
                    run({
                      type: 'layer.update',
                      payload: { layerId: layer.id, clipped: !layer.clipped }
                    })
                  }}
                />
                <ToolButton
                  label={layer.visible ? 'Hide layer' : 'Show layer'}
                  icon={layer.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                  onClick={(e) => {
                    e.stopPropagation()
                    run({
                      type: 'layer.update',
                      payload: { layerId: layer.id, visible: !layer.visible }
                    })
                  }}
                />
                <ToolButton
                  label={layer.locked ? 'Unlock layer' : 'Lock layer'}
                  icon={layer.locked ? <Lock size={14} /> : <Unlock size={14} />}
                  onClick={(e) => {
                    e.stopPropagation()
                    run({
                      type: 'layer.update',
                      payload: { layerId: layer.id, locked: !layer.locked }
                    })
                  }}
                />
                <ToolButton
                  label={`Delete ${layer.name}`}
                  data-testid={`delete-row-${layer.name}`}
                  icon={<Trash2 size={14} />}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleDeleteById(layer.id)
                  }}
                />
              </div>
            )
          })}
        </div>

        <div className="rm-layer-footer">
          <ToolButton
            label="Group layer"
            data-testid="group-layer-btn"
            disabled={!activeLayer}
            icon={<Layers size={18} />}
            onClick={() => {
              if (!activeLayer) return
              run({
                type: 'layer.group',
                payload: { name: 'Group', layerIds: [activeLayer.id] }
              })
            }}
          />
          <ToolButton
            label="Duplicate layer"
            data-testid="duplicate-layer-btn"
            disabled={!activeLayer}
            icon={<Copy size={18} />}
            onClick={handleDuplicate}
          />
          <ToolButton
            label="Merge down"
            data-testid="merge-layer-btn"
            disabled={!activeLayer || !belowLayerId}
            icon={<Merge size={18} />}
            onClick={() => {
              if (!activeLayer || !belowLayerId) return
              const res = onCommand({
                type: 'layer.merge',
                payload: { sourceLayerId: activeLayer.id, targetLayerId: belowLayerId }
              })
              if (res.ok) {
                setErrorMsg(null)
                onSelectLayer(belowLayerId)
              } else if (res.error) {
                setErrorMsg(res.error)
              }
            }}
          />
          <ToolButton
            label="Delete layer"
            data-testid="delete-layer-btn"
            disabled={!activeLayer}
            icon={<Trash2 size={18} />}
            onClick={handleDelete}
          />
        </div>
      </div>
    </Panel>
  )
}
