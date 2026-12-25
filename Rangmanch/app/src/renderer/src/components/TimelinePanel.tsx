import {
  Camera,
  Copy,
  Diamond,
  Layers as LayersIcon,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Scissors,
  Square,
  Trash2,
  Volume2
} from 'lucide-react'
import { useEffect, useRef, useState, type JSX, type PointerEvent as ReactPointerEvent } from 'react'
import type { Easing, Layer, Project } from '../../../shared/schema'
import { WebAudioMixer } from '../audio/WebAudioMixer'
import { Button, Panel, ToolButton } from './ui'
import './TimelinePanel.css'

export interface TimelinePanelProps {
  project: Project
  assetDataUrls?: Record<string, string>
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
  onImportMedia?: () => void
  onRecordAudio?: () => void
  isRecordingAudio?: boolean
  onCommand: (command: unknown) => { ok: boolean; error?: string }
}

const FRAME_WIDTH_PX = 26 // 24px cell + 2px gap

export function TimelinePanel({
  project,
  assetDataUrls = {},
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
  onImportMedia,
  onRecordAudio,
  isRecordingAudio = false,
  onCommand
}: TimelinePanelProps): JSX.Element {
  const [splitError, setSplitError] = useState<string | null>(null)
  const [selectedEasing, setSelectedEasing] = useState<Easing>('linear')
  const [cameraTrackSelected, setCameraTrackSelected] = useState(false)
  const [waveforms, setWaveforms] = useState<Record<string, number[]>>({})
  const mixerRef = useRef<WebAudioMixer | null>(null)

  const [dragOp, setDragOp] = useState<{
    layer: Layer
    mode: 'move' | 'trim-left' | 'trim-right'
    startX: number
    origStartFrame: number
    origDuration: number
    origTrimIn: number
    origTrimOut: number
  } | null>(null)

  const totalFrames = Math.max(project.durationFrames, 1)
  const frameNumbers = Array.from({ length: totalFrames }, (_, i) => i + 1)

  const activeLayer = project.layers[activeLayerId]
  const isAudioLayer = activeLayer?.type === 'audio' || activeLayer?.type === 'video'
  const activeLayerCels = Object.values(project.cels).filter((c) => c.layerId === activeLayerId)
  const currentCel = activeLayerCels.find(
    (c) => currentFrame >= c.startFrame && currentFrame < c.startFrame + c.holdFrames
  )

  // Decode audio waveforms for any audio/video layers with data URLs
  useEffect(() => {
    const audioLayers = Object.values(project.layers).filter(
      (l) => (l.type === 'audio' || l.type === 'video') && l.assetId && assetDataUrls[l.assetId]
    )
    if (audioLayers.length === 0) return

    if (!mixerRef.current) {
      mixerRef.current = new WebAudioMixer()
    }
    const mixer = mixerRef.current

    for (const layer of audioLayers) {
      const aid = layer.assetId!
      if (waveforms[aid]) continue
      const url = assetDataUrls[aid]!
      void mixer.decodeAsset(aid, url).then((buf) => {
        if (!buf) return
        const peaks = mixer.extractWaveformPeaks(buf, 48)
        setWaveforms((prev) => ({ ...prev, [aid]: peaks }))
      })
    }
  }, [project.layers, assetDataUrls, waveforms])

  // Handle dragging audio clips (move, trim-left, trim-right)
  useEffect(() => {
    if (!dragOp) return

    const handleMove = (e: PointerEvent): void => {
      const deltaFrames = Math.round((e.clientX - dragOp.startX) / FRAME_WIDTH_PX)
      if (dragOp.mode === 'move') {
        const nextStart = Math.max(1, dragOp.origStartFrame + deltaFrames)
        if (nextStart !== dragOp.layer.startFrame) {
          onCommand({
            type: 'layer.update',
            payload: { layerId: dragOp.layer.id, startFrame: nextStart }
          })
          if (nextStart + dragOp.origDuration - 1 > project.durationFrames) {
            onCommand({
              type: 'project.update',
              payload: { durationFrames: nextStart + dragOp.origDuration - 1 }
            })
          }
        }
      } else if (dragOp.mode === 'trim-right') {
        const nextDur = Math.max(1, dragOp.origDuration + deltaFrames)
        const nextTrimOut = Math.max(
          dragOp.origTrimIn + 0.05,
          dragOp.origTrimIn + nextDur / project.fps
        )
        onCommand({
          type: 'layer.update',
          payload: { layerId: dragOp.layer.id, duration: nextDur }
        })
        onCommand({
          type: 'audio.trim',
          payload: {
            layerId: dragOp.layer.id,
            trimIn: dragOp.origTrimIn,
            trimOut: nextTrimOut
          }
        })
      } else if (dragOp.mode === 'trim-left') {
        const clampedDelta = Math.min(dragOp.origDuration - 1, deltaFrames)
        const nextStart = Math.max(1, dragOp.origStartFrame + clampedDelta)
        const actualDelta = nextStart - dragOp.origStartFrame
        const nextDur = Math.max(1, dragOp.origDuration - actualDelta)
        const nextTrimIn = Math.max(0, dragOp.origTrimIn + actualDelta / project.fps)
        onCommand({
          type: 'layer.update',
          payload: { layerId: dragOp.layer.id, startFrame: nextStart, duration: nextDur }
        })
        onCommand({
          type: 'audio.trim',
          payload: {
            layerId: dragOp.layer.id,
            trimIn: nextTrimIn,
            trimOut: Math.max(nextTrimIn + 0.05, dragOp.origTrimOut)
          }
        })
      }
    }

    const handleUp = (): void => {
      setDragOp(null)
    }

    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [dragOp, onCommand, project.durationFrames, project.fps])

  const startClipDrag = (
    e: ReactPointerEvent,
    layer: Layer,
    mode: 'move' | 'trim-left' | 'trim-right'
  ): void => {
    e.stopPropagation()
    onSelectLayer(layer.id)
    setDragOp({
      layer,
      mode,
      startX: e.clientX,
      origStartFrame: layer.startFrame,
      origDuration: layer.duration,
      origTrimIn: layer.mediaSettings?.trimIn ?? 0,
      origTrimOut: layer.mediaSettings?.trimOut ?? layer.duration / project.fps
    })
  }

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
          {onImportMedia ? (
            <Button
              variant="secondary"
              data-testid="add-music-btn"
              onClick={onImportMedia}
              title="Add music or audio file (MP3, WAV, M4A)"
            >
              <Music size={16} />
              Add music
            </Button>
          ) : null}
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

          {isAudioLayer && activeLayer ? (
            <div className="rm-timeline-group">
              <label className="rm-slider-label" htmlFor="rm-audio-start-input">
                Start frame
              </label>
              <input
                id="rm-audio-start-input"
                type="number"
                className="rm-slider-num"
                min={1}
                value={activeLayer.startFrame}
                data-testid="audio-start-input"
                onChange={(e) => {
                  const val = Math.max(1, Math.round(Number(e.target.value) || 1))
                  onCommand({
                    type: 'layer.update',
                    payload: { layerId: activeLayer.id, startFrame: val }
                  })
                }}
              />
            </div>
          ) : null}
        </div>

        <div className="rm-timeline-tracks">
          {[...project.layerOrder].reverse().map((lid) => {
            const layer = project.layers[lid]
            if (!layer) return null

            if (layer.type === 'audio' || layer.type === 'video') {
              const peaks = (layer.assetId && waveforms[layer.assetId]) || [
                0.3, 0.7, 0.5, 0.9, 0.4, 0.8, 0.6, 0.3, 0.75, 0.55, 0.85, 0.45
              ]
              const offsetPx = (layer.startFrame - 1) * FRAME_WIDTH_PX
              const widthPx = Math.max(24, layer.duration * FRAME_WIDTH_PX - 2)

              return (
                <div key={lid} className="rm-track-row" data-testid={`audio-track-${layer.name}`}>
                  <span
                    className="rm-track-label"
                    style={{
                      fontWeight: !cameraTrackSelected && lid === activeLayerId ? 600 : 400,
                      cursor: 'pointer'
                    }}
                    onClick={() => {
                      setCameraTrackSelected(false)
                      onSelectLayer(lid)
                    }}
                  >
                    <Music size={12} style={{ marginRight: 4 }} />
                    {layer.name}
                  </span>
                  <div className="rm-track-frames" style={{ position: 'relative' }}>
                    <div
                      className="rm-audio-clip-wrap"
                      data-testid={`audio-clip-${layer.name}`}
                      title="Drag to move across frames; drag edges to trim"
                      style={{ marginLeft: `${offsetPx}px`, width: `${widthPx}px` }}
                      onPointerDown={(e) => startClipDrag(e, layer, 'move')}
                    >
                      <div
                        className="rm-audio-trim-handle"
                        title="Trim start"
                        onPointerDown={(e) => startClipDrag(e, layer, 'trim-left')}
                      />
                      <svg
                        className="rm-audio-waveform"
                        viewBox={`0 0 ${peaks.length * 4} 24`}
                        preserveAspectRatio="none"
                        aria-label={`${layer.name} waveform`}
                      >
                        {peaks.map((pk, idx) => {
                          const h = Math.max(2, pk * 20)
                          return (
                            <rect
                              key={idx}
                              x={idx * 4 + 1}
                              y={(24 - h) / 2}
                              width={2}
                              height={h}
                              fill="currentColor"
                              rx={1}
                            />
                          )
                        })}
                      </svg>
                      <div
                        className="rm-audio-trim-handle"
                        title="Trim end"
                        onPointerDown={(e) => startClipDrag(e, layer, 'trim-right')}
                      />
                    </div>
                  </div>
                </div>
              )
            }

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
