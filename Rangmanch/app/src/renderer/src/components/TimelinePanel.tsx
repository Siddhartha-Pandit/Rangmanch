import {
  Camera,
  Copy,
  Diamond,
  Layers as LayersIcon,
  Mic,
  Pause,
  Play,
  Plus,
  Repeat,
  Scissors,
  Square,
  Trash2,
  Volume2
} from 'lucide-react'
import { useState, type JSX } from 'react'
import type { Easing, Project } from '../../../shared/schema'
import { Button, Panel, ToolButton } from './ui'
import './TimelinePanel.css'

export interface TimelinePanelProps {
  project: Project
  activeLayerId: string
  currentFrame: number
  isPlaying: boolean
  loopPlayback: boolean
  onionSkin: boolean
  onSelectFrame: (frame: number) => void
  onTogglePlay: () => void
  onToggleLoop: () => void
  onToggleOnionSkin: () => void
  onSelectLayer: (layerId: string) => void
  onRecordAudio?: () => void
  isRecordingAudio?: boolean
  onCommand: (command: unknown) => { ok: boolean; error?: string }
}

export function TimelinePanel({
  project,
  activeLayerId,
  currentFrame,
  isPlaying,
  loopPlayback,
  onionSkin,
  onSelectFrame,
  onTogglePlay,
  onToggleLoop,
  onToggleOnionSkin,
  onSelectLayer,
  onRecordAudio,
  isRecordingAudio = false,
  onCommand
}: TimelinePanelProps): JSX.Element {
  const [splitError, setSplitError] = useState<string | null>(null)
  const [selectedEasing, setSelectedEasing] = useState<Easing>('linear')
  const [cameraTrackSelected, setCameraTrackSelected] = useState(false)
  const totalFrames = Math.max(project.durationFrames, 1)
  const frameNumbers = Array.from({ length: totalFrames }, (_, i) => i + 1)

  const activeLayer = project.layers[activeLayerId]
  const isAudioLayer = activeLayer?.type === 'audio' || activeLayer?.type === 'video'
  const activeLayerCels = Object.values(project.cels).filter((c) => c.layerId === activeLayerId)
  const currentCel = activeLayerCels.find(
    (c) => currentFrame >= c.startFrame && currentFrame < c.startFrame + c.holdFrames
  )

  const handleAddFrame = (): void => {
    const nextStart = totalFrames + 1
    onCommand({
      type: 'cel.add',
      payload: { layerId: activeLayerId, startFrame: nextStart, holdFrames: 1 }
    })
    onSelectFrame(nextStart)
  }

  const handleCopyFrame = (): void => {
    if (!currentCel) return
    const nextStart = totalFrames + 1
    onCommand({
      type: 'cel.copy',
      payload: { sourceCelId: currentCel.id, targetStartFrame: nextStart }
    })
    onSelectFrame(nextStart)
  }

  const handleHoldFrame = (): void => {
    if (!currentCel) return
    onCommand({
      type: 'cel.hold',
      payload: { celId: currentCel.id, holdFrames: currentCel.holdFrames + 1 }
    })
  }

  const handleDeleteFrame = (): void => {
    if (!currentCel) return
    const res = onCommand({
      type: 'cel.delete',
      payload: { celId: currentCel.id }
    })
    if (res.ok && currentFrame > 1) {
      onSelectFrame(currentFrame - 1)
    }
  }

  const secondsText = ((currentFrame - 1) / project.fps).toFixed(2)

  return (
    <Panel
      title="Timeline"
      actions={
        <div className="rm-timeline-group" data-testid="timeline-controls">
          <ToolButton
            label={isPlaying ? 'Pause' : 'Play'}
            shortcut="Space"
            data-testid="play-btn"
            active={isPlaying}
            icon={isPlaying ? <Pause size={20} /> : <Play size={20} />}
            onClick={onTogglePlay}
          />
          <ToolButton
            label="Loop"
            data-testid="loop-btn"
            active={loopPlayback}
            icon={<Repeat size={20} />}
            onClick={onToggleLoop}
          />
          <ToolButton
            label="Onion skin"
            data-testid="onion-skin-btn"
            active={onionSkin}
            icon={<LayersIcon size={20} />}
            onClick={onToggleOnionSkin}
          />
          <ToolButton
            label="Add frame"
            data-testid="add-frame-btn"
            icon={<Plus size={20} />}
            onClick={handleAddFrame}
          />
          <ToolButton
            label="Copy frame"
            disabled={!currentCel}
            icon={<Copy size={18} />}
            onClick={handleCopyFrame}
          />
          <Button
            variant="secondary"
            disabled={!currentCel}
            data-testid="hold-frame-btn"
            onClick={handleHoldFrame}
          >
            Hold +1
          </Button>
          <ToolButton
            label="Delete frame"
            disabled={!currentCel || activeLayerCels.length <= 1}
            icon={<Trash2 size={18} />}
            onClick={handleDeleteFrame}
          />
          <Button
            variant="secondary"
            data-testid="add-keyframe-btn"
            onClick={() => {
              if (cameraTrackSelected) {
                onCommand({
                  type: 'keyframe.set',
                  payload: {
                    targetType: 'camera',
                    targetId: project.camera.id,
                    property: 'scale',
                    frame: currentFrame,
                    value: project.camera.zoom,
                    easing: selectedEasing
                  }
                })
              } else if (activeLayer) {
                onCommand({
                  type: 'keyframe.set',
                  payload: {
                    targetType: 'layer',
                    targetId: activeLayer.id,
                    property: 'opacity',
                    frame: currentFrame,
                    value: activeLayer.opacity,
                    easing: selectedEasing
                  }
                })
              }
            }}
          >
            <Diamond size={14} style={{ color: 'var(--rm-secondary)' }} />
            Key
          </Button>
          <select
            aria-label="Keyframe easing"
            className="rm-select"
            style={{ height: '32px' }}
            value={selectedEasing}
            onChange={(e) => setSelectedEasing(e.target.value as Easing)}
          >
            <option value="linear">linear</option>
            <option value="easeIn">easeIn</option>
            <option value="easeOut">easeOut</option>
            <option value="easeInOut">easeInOut</option>
            <option value="hold">hold</option>
          </select>
          {onRecordAudio ? (
            <ToolButton
              label={isRecordingAudio ? 'Stop recording' : 'Record audio'}
              data-testid="record-audio-btn"
              active={isRecordingAudio}
              icon={isRecordingAudio ? <Square size={18} /> : <Mic size={18} />}
              onClick={onRecordAudio}
            />
          ) : null}
          {isAudioLayer && activeLayer ? (
            <>
              <ToolButton
                label="Split audio at playhead"
                data-testid="split-audio-btn"
                icon={<Scissors size={18} />}
                onClick={() => {
                  const res = onCommand({
                    type: 'audio.split',
                    payload: { layerId: activeLayer.id, splitFrame: currentFrame }
                  })
                  setSplitError(res.ok ? null : res.error ?? 'Cannot split here')
                }}
              />
              <Button
                variant="secondary"
                data-testid="mute-audio-btn"
                onClick={() => {
                  const nextVol = (activeLayer.mediaSettings?.volume ?? 1) > 0 ? 0 : 1
                  onCommand({
                    type: 'audio.volume',
                    payload: { layerId: activeLayer.id, volume: nextVol }
                  })
                }}
              >
                <Volume2 size={16} />
                {Math.round((activeLayer.mediaSettings?.volume ?? 1) * 100)}%
              </Button>
            </>
          ) : null}
        </div>
      }
    >
      <div className="rm-timeline" data-testid="timeline-panel">
        {splitError ? (
          <span className="rm-field-error" role="alert">
            {splitError}
          </span>
        ) : null}
        <div className="rm-timeline-toolbar">
          <div className="rm-timeline-group">
            <label className="rm-slider-label" htmlFor="rm-frame-input">
              Frame
            </label>
            <input
              id="rm-frame-input"
              type="number"
              className="rm-slider-num"
              min={1}
              max={totalFrames}
              value={currentFrame}
              data-testid="current-frame-input"
              onChange={(e) => {
                const v = Number(e.target.value)
                if (!Number.isNaN(v)) onSelectFrame(v)
              }}
            />
            <span className="rm-empty-hint rm-tabular" data-testid="timeline-readout">
              / {totalFrames} · {secondsText}s · {project.fps} fps
            </span>
          </div>
        </div>

        <div className="rm-timeline-tracks">
          {[...project.layerOrder].reverse().map((lid) => {
            const layer = project.layers[lid]
            if (!layer) return null
            const cels = Object.values(project.cels).filter((c) => c.layerId === lid)
            return (
              <div key={lid} className="rm-track-row">
                <span
                  className="rm-track-label"
                  style={{ fontWeight: !cameraTrackSelected && lid === activeLayerId ? 600 : 400 }}
                  onClick={() => {
                    setCameraTrackSelected(false)
                    onSelectLayer(lid)
                  }}
                >
                  {layer.name}
                </span>
                <div className="rm-track-frames">
                  {frameNumbers.map((f) => {
                    const hasCel = cels.some(
                      (c) => f >= c.startFrame && f < c.startFrame + c.holdFrames
                    )
                    const hasKeyframe = project.keyframes.some(
                      (k) => k.targetType === 'layer' && k.targetId === lid && k.frame === f
                    )
                    return (
                      <button
                        key={f}
                        type="button"
                        className="rm-frame-cell"
                        data-has-cel={hasCel ? 'true' : 'false'}
                        data-current={f === currentFrame ? 'true' : 'false'}
                        onClick={() => {
                          setCameraTrackSelected(false)
                          onSelectLayer(lid)
                          onSelectFrame(f)
                        }}
                      >
                        {hasKeyframe ? (
                          <Diamond size={12} style={{ color: 'var(--rm-secondary)' }} />
                        ) : (
                          f
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}

          <div className="rm-track-row">
            <span
              className="rm-track-label"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontWeight: cameraTrackSelected ? 600 : 400,
                cursor: 'pointer'
              }}
              onClick={() => setCameraTrackSelected(true)}
            >
              <Camera size={14} /> Camera
            </span>
            <div className="rm-track-frames">
              {frameNumbers.map((f) => {
                const hasCamKey = project.keyframes.some(
                  (k) => k.targetType === 'camera' && k.frame === f
                )
                return (
                  <button
                    key={`cam-${f}`}
                    type="button"
                    className="rm-frame-cell"
                    data-current={f === currentFrame ? 'true' : 'false'}
                    onClick={() => {
                      setCameraTrackSelected(true)
                      onSelectFrame(f)
                    }}
                  >
                    {hasCamKey ? (
                      <Diamond size={12} style={{ color: 'var(--rm-secondary)' }} />
                    ) : (
                      '·'
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </Panel>
  )
}
