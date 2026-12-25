import { useCallback, useEffect, useMemo, useRef, useState, type JSX, type PointerEvent } from 'react'
import { evaluateCameraAtFrame, evaluateLayerAtFrame } from '../../../shared/keyframes'
import { computeWorldBones, deformStrokePoints } from '../../../shared/rigging'
import type { Project, StrokePoint } from '../../../shared/schema'
import type { SelectionShape } from '../../../shared/selection'
import { WebGLCanvas, type RenderStroke } from './WebGLCanvas'

export type SelectionToolMode = 'rectangle' | 'ellipse' | 'lasso'

export interface StudioCanvasProps {
  project: Project
  assetDataUrls?: Record<string, string>
  activeLayerId: string
  currentFrame: number
  onionSkin: boolean
  activeTool: string
  activeBrushId: string
  selectionMode: SelectionToolMode
  selectionShape: SelectionShape | null
  eraserMode: 'partial' | 'whole'
  brushColor: string
  toolSize: number
  toolOpacity: number
  fillGapSize: number
  viewZoom: number
  viewPanX: number
  viewPanY: number
  viewRotationDeg: number
  aiDrawingStroke?: {
    color: string
    size: number
    opacity: number
    points: StrokePoint[]
  } | null
  aiIsDrawing?: boolean
  manchMode?: boolean
  selectedBoneId?: string | null
  onSelectBone?: (boneId: string) => void
  onChangeSelectionShape: (shape: SelectionShape | null) => void
  onCommitStroke: (celId: string, points: StrokePoint[]) => { ok: boolean; error?: string }
  onCommitErase: (celId: string, points: StrokePoint[]) => { ok: boolean; error?: string }
  onCommitSmudge?: (celId: string, points: StrokePoint[]) => { ok: boolean; error?: string }
  onRemoveStroke: (celId: string, actionId: string) => { ok: boolean; error?: string }
  onCommitFill: (
    celId: string,
    x: number,
    y: number,
    needsConfirm: boolean
  ) => void
  onPickColor?: (hex: string) => void
  onDrawBlocked?: (message: string) => void
}

function hitTestAction(
  points: StrokePoint[],
  strokeSize: number,
  x: number,
  y: number,
  eraserRadius: number
): boolean {
  const threshold = Math.max(8, strokeSize / 2 + eraserRadius)
  const thresholdSq = threshold * threshold
  for (const pt of points) {
    const dx = pt.x - x
    const dy = pt.y - y
    if (dx * dx + dy * dy <= thresholdSq) {
      return true
    }
  }
  return false
}

export function StudioCanvas({
  project,
  assetDataUrls = {},
  activeLayerId,
  currentFrame,
  onionSkin,
  activeTool,
  activeBrushId,
  selectionMode,
  selectionShape,
  eraserMode,
  brushColor,
  toolSize,
  toolOpacity,
  fillGapSize,
  viewZoom,
  viewPanX,
  viewPanY,
  viewRotationDeg,
  aiDrawingStroke = null,
  aiIsDrawing = false,
  manchMode = false,
  selectedBoneId = null,
  onSelectBone,
  onChangeSelectionShape,
  onCommitStroke,
  onCommitErase,
  onCommitSmudge,
  onRemoveStroke,
  onCommitFill,
  onPickColor,
  onDrawBlocked
}: StudioCanvasProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<WebGLCanvas | null>(null)
  const activePointsRef = useRef<StrokePoint[]>([])
  const selectionStartRef = useRef<{ x: number; y: number } | null>(null)
  const lassoPointsRef = useRef<Array<{ x: number; y: number }>>([])
  const strokeStartMsRef = useRef<number>(0)
  const [isDrawing, setIsDrawing] = useState(false)
  const [liveVersion, setLiveVersion] = useState(0)
  const [cursorCanvasPos, setCursorCanvasPos] = useState<{ x: number; y: number } | null>(null)

  const activeCelId = useMemo(() => {
    const cel = Object.values(project.cels).find(
      (c) =>
        c.layerId === activeLayerId &&
        currentFrame >= c.startFrame &&
        currentFrame < c.startFrame + c.holdFrames
    )
    return cel?.id ?? null
  }, [project.cels, activeLayerId, currentFrame])

  const committedStrokes = useMemo<RenderStroke[]>(() => {
    const result: RenderStroke[] = []
    const pushCelStrokes = (celId: string, opacityScale: number): void => {
      const cel = project.cels[celId]
      if (!cel) return
      for (const actionId of cel.actionIds) {
        const action = project.actions[actionId]
        const points = project.strokePoints[actionId] ?? []
        if (!action) continue
        if (action.type === 'fill' && action.fill) {
          result.push({
            mode: 'fill',
            color: action.color,
            size: 1,
            opacity: action.opacity * opacityScale,
            points: [],
            fill: action.fill
          })
          continue
        }
        if (action.type !== 'stroke' && action.type !== 'erase' && action.type !== 'smudge') continue
        const celLayer = project.layers[cel.layerId]
        const rig = celLayer?.rigId ? project.rigs[celLayer.rigId] : undefined
        const weights = celLayer?.rigId ? project.weights[celLayer.rigId] ?? [] : []
        const deformedPoints =
          rig && weights.length > 0
            ? deformStrokePoints(actionId, points, rig, weights, project.keyframes, currentFrame)
            : points

        result.push({
          mode: action.type,
          brushId: action.brushId,
          seed: action.seed,
          color: action.color,
          size: action.size,
          opacity: action.opacity * opacityScale,
          points: deformedPoints
        })
      }
    }

    for (let i = 0; i < project.layerOrder.length; i++) {
      const layerId = project.layerOrder[i]!
      const layer = project.layers[layerId]
      if (!layer || !layer.visible || layer.type !== 'drawing') {
        continue
      }
      if (currentFrame < layer.startFrame || currentFrame >= layer.startFrame + layer.duration) {
        continue
      }
      const parentGroup = layer.parentId ? project.layers[layer.parentId] : undefined
      if (parentGroup && !parentGroup.visible) {
        continue
      }
      if (layer.clipped && i === 0) {
        continue
      }
      const effectiveOpacity = (evaluateLayerAtFrame(project, layerId, currentFrame)?.opacity ?? layer.opacity) * (parentGroup ? parentGroup.opacity : 1)
      const layerCels = Object.values(project.cels)
        .filter((c) => c.layerId === layerId)
        .sort((a, b) => a.startFrame - b.startFrame)

      const currentCel = layerCels.find(
        (c) => currentFrame >= c.startFrame && currentFrame < c.startFrame + c.holdFrames
      )

      if (onionSkin) {
        const prevCel = layerCels
          .filter((c) => c.startFrame + c.holdFrames - 1 < currentFrame)
          .pop()
        if (prevCel) pushCelStrokes(prevCel.id, effectiveOpacity * 0.25)
        const nextCel = layerCels.find((c) => c.startFrame > currentFrame)
        if (nextCel) pushCelStrokes(nextCel.id, effectiveOpacity * 0.2)
      }

      if (currentCel) {
        pushCelStrokes(currentCel.id, effectiveOpacity)
      }
    }
    return result
  }, [project, currentFrame, onionSkin])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }
    const renderer = new WebGLCanvas(canvas)
    rendererRef.current = renderer
    return () => {
      renderer.dispose()
      rendererRef.current = null
    }
  }, [])

  useEffect(() => {
    const renderer = rendererRef.current
    if (!renderer) {
      return
    }
    const allStrokes: RenderStroke[] = [...committedStrokes]
    if (aiDrawingStroke && aiDrawingStroke.points.length > 0) {
      allStrokes.push({
        mode: 'stroke',
        color: aiDrawingStroke.color,
        size: aiDrawingStroke.size,
        opacity: aiDrawingStroke.opacity,
        points: aiDrawingStroke.points
      })
    }
    if (activePointsRef.current.length > 0) {
      allStrokes.push({
        mode: activeTool === 'eraser' ? 'erase' : activeTool === 'smudge' ? 'smudge' : 'stroke',
        brushId: activeBrushId,
        seed: 1,
        color: brushColor,
        size: toolSize,
        opacity: toolOpacity / 100,
        points: activePointsRef.current
      })
    }

    renderer.render(project.width, project.height, project.background, allStrokes)
  }, [
    project.width,
    project.height,
    project.background,
    committedStrokes,
    aiDrawingStroke,
    activeTool,
    activeBrushId,
    brushColor,
    toolSize,
    toolOpacity,
    liveVersion
  ])

  const toCanvasPoint = useCallback(
    (e: PointerEvent<HTMLCanvasElement>): StrokePoint => {
      const canvas = canvasRef.current!
      const rect = canvas.getBoundingClientRect()
      const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * project.width
      const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * project.height
      const hasPressure = e.pointerType === 'pen' && e.pressure > 0
      const pressure = hasPressure ? e.pressure : 0.65
      return {
        x,
        y,
        pressure,
        tiltX: Number.isFinite(e.tiltX) ? e.tiltX : 0,
        tiltY: Number.isFinite(e.tiltY) ? e.tiltY : 0,
        time: Math.max(0, performance.now() - strokeStartMsRef.current)
      }
    },
    [project.width, project.height]
  )

  const eraseWholeStrokeAt = (pt: StrokePoint): void => {
    if (!activeCelId) {
      return
    }
    const cel = project.cels[activeCelId]
    if (!cel) {
      return
    }
    for (let i = cel.actionIds.length - 1; i >= 0; i--) {
      const actionId = cel.actionIds[i]!
      const action = project.actions[actionId]
      const points = project.strokePoints[actionId]
      if (!action || !points || action.type !== 'stroke') {
        continue
      }
      if (hitTestAction(points, action.size, pt.x, pt.y, toolSize / 2)) {
        onRemoveStroke(activeCelId, actionId)
        break
      }
    }
  }

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>): void => {
    if (activeTool === 'eyedropper') {
      const canvas = canvasRef.current
      const renderer = rendererRef.current
      if (canvas && renderer) {
        const rect = canvas.getBoundingClientRect()
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width)
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height)
        const picked = renderer.pickColorAt(nx, ny)
        if (picked) {
          onPickColor?.(picked)
        }
      }
      return
    }

    if (activeTool === 'fill' && activeCelId) {
      const activeLayer = project.layers[activeLayerId]
      if (!activeLayer || activeLayer.locked || !activeLayer.visible) {
        onDrawBlocked?.('Unlock or show this layer to draw')
        return
      }
      const pt = toCanvasPoint(e)
      const hitBoundary =
        rendererRef.current?.checkFillHitsBoundary(
          project.width,
          project.height,
          pt.x,
          pt.y,
          32,
          fillGapSize
        ) ?? false
      onCommitFill(activeCelId, pt.x, pt.y, hitBoundary)
      return
    }

    if (activeTool === 'selection') {
      const pt = toCanvasPoint(e)
      e.currentTarget.setPointerCapture(e.pointerId)
      selectionStartRef.current = { x: pt.x, y: pt.y }
      lassoPointsRef.current = [{ x: pt.x, y: pt.y }]
      setIsDrawing(true)
      return
    }

    if ((activeTool !== 'brush' && activeTool !== 'eraser' && activeTool !== 'smudge') || !activeCelId) {
      return
    }
    const activeLayer = project.layers[activeLayerId]
    if (!activeLayer || activeLayer.locked || !activeLayer.visible) {
      onDrawBlocked?.('Unlock or show this layer to draw')
      return
    }

    const pt = toCanvasPoint(e)
    if (activeTool === 'eraser' && eraserMode === 'whole') {
      e.currentTarget.setPointerCapture(e.pointerId)
      setIsDrawing(true)
      eraseWholeStrokeAt(pt)
      return
    }

    e.currentTarget.setPointerCapture(e.pointerId)
    strokeStartMsRef.current = performance.now()
    activePointsRef.current = [pt]
    setIsDrawing(true)
    setLiveVersion((v) => v + 1)
  }

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>): void => {
    const pt = toCanvasPoint(e)
    if (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge') {
      setCursorCanvasPos({ x: pt.x, y: pt.y })
    } else if (cursorCanvasPos) {
      setCursorCanvasPos(null)
    }

    if (!isDrawing) {
      return
    }
    if (activeTool === 'selection' && selectionStartRef.current) {
      const start = selectionStartRef.current
      if (selectionMode === 'rectangle') {
        onChangeSelectionShape({
          kind: 'rectangle',
          x: Math.min(start.x, pt.x),
          y: Math.min(start.y, pt.y),
          width: Math.abs(pt.x - start.x),
          height: Math.abs(pt.y - start.y)
        })
      } else if (selectionMode === 'ellipse') {
        onChangeSelectionShape({
          kind: 'ellipse',
          cx: (start.x + pt.x) / 2,
          cy: (start.y + pt.y) / 2,
          rx: Math.max(1, Math.abs(pt.x - start.x) / 2),
          ry: Math.max(1, Math.abs(pt.y - start.y) / 2)
        })
      } else {
        lassoPointsRef.current.push({ x: pt.x, y: pt.y })
        if (lassoPointsRef.current.length >= 3) {
          onChangeSelectionShape({ kind: 'lasso', points: [...lassoPointsRef.current] })
        }
      }
      return
    }
    if (activeTool === 'eraser' && eraserMode === 'whole') {
      eraseWholeStrokeAt(pt)
      return
    }
    activePointsRef.current.push(pt)
    setLiveVersion((v) => v + 1)
  }

  const finishStroke = (): void => {
    if (!isDrawing) {
      return
    }
    if (activeTool === 'selection') {
      selectionStartRef.current = null
      lassoPointsRef.current = []
      setIsDrawing(false)
      return
    }
    if (activeTool === 'eraser' && eraserMode === 'whole') {
      setIsDrawing(false)
      return
    }
    const points = [...activePointsRef.current]
    activePointsRef.current = []
    setIsDrawing(false)
    setLiveVersion((v) => v + 1)

    if (activeCelId && points.length > 0) {
      const res =
        activeTool === 'eraser'
          ? onCommitErase(activeCelId, points)
          : activeTool === 'smudge' && onCommitSmudge
            ? onCommitSmudge(activeCelId, points)
            : onCommitStroke(activeCelId, points)
      if (!res.ok && res.error) {
        onDrawBlocked?.(res.error)
      }
    }
  }

  const worldBones = useMemo(() => {
    const activeLayer = project.layers[activeLayerId]
    if (!manchMode || !activeLayer?.rigId) return []
    const rig = project.rigs[activeLayer.rigId]
    if (!rig) return []
    return Array.from(computeWorldBones(rig, project.keyframes, currentFrame, false).values())
  }, [manchMode, project, activeLayerId, currentFrame])

  const camAtFrame = useMemo(
    () => evaluateCameraAtFrame(project, currentFrame),
    [project, currentFrame]
  )

  return (
    <div
      style={{
        position: 'relative',
        maxWidth: '100%',
        maxHeight: '100%',
        aspectRatio: `${project.width} / ${project.height}`,
        transform: `translate(${viewPanX - camAtFrame.x}px, ${viewPanY - camAtFrame.y}px) scale(${viewZoom * camAtFrame.zoom}) rotate(${viewRotationDeg + camAtFrame.rotation}deg)`,
        transformOrigin: 'center center',
        background: project.background ?? 'transparent'
      }}
    >
      {project.layerOrder.map((lid) => {
        const layer = project.layers[lid]
        if (!layer || !layer.visible || !layer.assetId) return null
        const url = assetDataUrls[layer.assetId]
        if (!url) return null
        if (layer.type === 'image') {
          return (
            <img
              key={layer.id}
              src={url}
              alt={layer.name}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                opacity: layer.opacity,
                pointerEvents: 'none'
              }}
            />
          )
        }
        if (layer.type === 'video') {
          return (
            <video
              key={layer.id}
              src={url}
              muted
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                opacity: layer.opacity,
                pointerEvents: 'none'
              }}
            />
          )
        }
        return null
      })}

      <canvas
        ref={canvasRef}
        data-testid="studio-canvas"
        width={Math.min(project.width, 1920)}
        height={Math.min(project.height, 1920)}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'block',
          background: 'transparent',
          border: '1px solid var(--rm-border)',
          borderRadius: '2px',
          touchAction: 'none',
          cursor:
            activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'selection'
              ? 'crosshair'
              : 'pointer'
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        onPointerLeave={() => setCursorCanvasPos(null)}
      />

      {cursorCanvasPos &&
      (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge') ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          data-testid="brush-cursor-ring"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          <circle
            cx={cursorCanvasPos.x}
            cy={cursorCanvasPos.y}
            r={Math.max(2, toolSize / 2)}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.75}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <circle
            cx={cursorCanvasPos.x}
            cy={cursorCanvasPos.y}
            r={Math.max(2, toolSize / 2)}
            fill="none"
            stroke="#1E1E22"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            strokeDasharray={`${Math.max(1.5, project.width / (420 * viewZoom))} ${Math.max(2, project.width / (320 * viewZoom))}`}
          />
        </svg>
      ) : null}

      {selectionShape ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          {selectionShape.kind === 'rectangle' ? (
            <rect
              x={selectionShape.x}
              y={selectionShape.y}
              width={selectionShape.width}
              height={selectionShape.height}
              fill="rgba(31, 78, 154, 0.1)"
              stroke="#1F4E9A"
              strokeWidth={Math.max(2, project.width / 400)}
              strokeDasharray="8 6"
            />
          ) : null}
          {selectionShape.kind === 'ellipse' ? (
            <ellipse
              cx={selectionShape.cx}
              cy={selectionShape.cy}
              rx={selectionShape.rx}
              ry={selectionShape.ry}
              fill="rgba(31, 78, 154, 0.1)"
              stroke="#1F4E9A"
              strokeWidth={Math.max(2, project.width / 400)}
              strokeDasharray="8 6"
            />
          ) : null}
          {selectionShape.kind === 'lasso' ? (
            <polygon
              points={selectionShape.points.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="rgba(31, 78, 154, 0.1)"
              stroke="#1F4E9A"
              strokeWidth={Math.max(2, project.width / 400)}
              strokeDasharray="8 6"
            />
          ) : null}
        </svg>
      ) : null}

      {aiIsDrawing ? (
        <div
          data-testid="ai-drawing-badge"
          style={{
            position: 'absolute',
            top: '12px',
            left: '12px',
            padding: '4px 10px',
            borderRadius: '8px',
            background: 'var(--rm-primary)',
            color: 'var(--rm-on-primary)',
            fontSize: '12px',
            fontWeight: 600,
            pointerEvents: 'none'
          }}
        >
          AI is drawing...
        </div>
      ) : null}

      {manchMode && worldBones.length > 0 ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          {worldBones.map((wb) => {
            const isSel = wb.bone.id === selectedBoneId
            return (
              <g
                key={wb.bone.id}
                style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                onClick={() => onSelectBone?.(wb.bone.id)}
              >
                <line
                  x1={wb.startX}
                  y1={wb.startY}
                  x2={wb.endX}
                  y2={wb.endY}
                  stroke={isSel ? '#B4233C' : '#1F4E9A'}
                  strokeWidth={Math.max(4, project.width / 220)}
                  strokeLinecap="round"
                />
                <circle
                  cx={wb.startX}
                  cy={wb.startY}
                  r={Math.max(6, project.width / 160)}
                  fill="#FFFFFF"
                  stroke="#1F4E9A"
                  strokeWidth={3}
                />
                <circle
                  cx={wb.endX}
                  cy={wb.endY}
                  r={Math.max(5, project.width / 200)}
                  fill="#7FA8EE"
                  stroke="#1F4E9A"
                  strokeWidth={2}
                />
              </g>
            )
          })}
        </svg>
      ) : null}
    </div>
  )
}
