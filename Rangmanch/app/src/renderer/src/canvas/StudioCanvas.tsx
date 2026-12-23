import { useCallback, useEffect, useMemo, useRef, useState, type JSX, type PointerEvent } from 'react'
import type { Project, StrokePoint } from '../../../shared/schema'
import { WebGLCanvas, type RenderStroke } from './WebGLCanvas'

export interface StudioCanvasProps {
  project: Project
  activeLayerId: string
  activeTool: string
  eraserMode: 'partial' | 'whole'
  brushColor: string
  toolSize: number
  toolOpacity: number
  onCommitStroke: (celId: string, points: StrokePoint[]) => { ok: boolean; error?: string }
  onCommitErase: (celId: string, points: StrokePoint[]) => { ok: boolean; error?: string }
  onRemoveStroke: (celId: string, actionId: string) => { ok: boolean; error?: string }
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
  activeLayerId,
  activeTool,
  eraserMode,
  brushColor,
  toolSize,
  toolOpacity,
  onCommitStroke,
  onCommitErase,
  onRemoveStroke,
  onPickColor,
  onDrawBlocked
}: StudioCanvasProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<WebGLCanvas | null>(null)
  const activePointsRef = useRef<StrokePoint[]>([])
  const strokeStartMsRef = useRef<number>(0)
  const [isDrawing, setIsDrawing] = useState(false)
  const [liveVersion, setLiveVersion] = useState(0)

  const activeCelId = useMemo(() => {
    const cel = Object.values(project.cels).find((c) => c.layerId === activeLayerId)
    return cel?.id ?? null
  }, [project.cels, activeLayerId])

  const committedStrokes = useMemo<RenderStroke[]>(() => {
    const result: RenderStroke[] = []
    for (let i = 0; i < project.layerOrder.length; i++) {
      const layerId = project.layerOrder[i]!
      const layer = project.layers[layerId]
      if (!layer || !layer.visible || layer.type !== 'drawing') {
        continue
      }
      const parentGroup = layer.parentId ? project.layers[layer.parentId] : undefined
      if (parentGroup && !parentGroup.visible) {
        continue
      }
      // Clipped layer requires a visible base layer below it
      if (layer.clipped && i === 0) {
        continue
      }
      const effectiveOpacity = layer.opacity * (parentGroup ? parentGroup.opacity : 1)
      const cel = Object.values(project.cels).find((c) => c.layerId === layerId)
      if (!cel) {
        continue
      }
      for (const actionId of cel.actionIds) {
        const action = project.actions[actionId]
        const points = project.strokePoints[actionId]
        if (!action || !points || (action.type !== 'stroke' && action.type !== 'erase')) {
          continue
        }
        result.push({
          mode: action.type,
          color: action.color,
          size: action.size,
          opacity: action.opacity * effectiveOpacity,
          points
        })
      }
    }
    return result
  }, [project])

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
    const allStrokes: RenderStroke[] =
      activePointsRef.current.length > 0
        ? [
            ...committedStrokes,
            {
              mode: activeTool === 'eraser' ? 'erase' : 'stroke',
              color: brushColor,
              size: toolSize,
              opacity: toolOpacity / 100,
              points: activePointsRef.current
            }
          ]
        : committedStrokes

    renderer.render(project.width, project.height, project.background, allStrokes)
  }, [
    project.width,
    project.height,
    project.background,
    committedStrokes,
    activeTool,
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

    if ((activeTool !== 'brush' && activeTool !== 'eraser') || !activeCelId) {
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
    if (!isDrawing) {
      return
    }
    const pt = toCanvasPoint(e)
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
          : onCommitStroke(activeCelId, points)
      if (!res.ok && res.error) {
        onDrawBlocked?.(res.error)
      }
    }
  }

  return (
    <canvas
      ref={canvasRef}
      data-testid="studio-canvas"
      width={Math.min(project.width, 1920)}
      height={Math.min(project.height, 1920)}
      style={{
        maxWidth: '100%',
        maxHeight: '100%',
        aspectRatio: `${project.width} / ${project.height}`,
        background: project.background ?? 'transparent',
        border: '1px solid var(--rm-border)',
        borderRadius: '2px',
        touchAction: 'none',
        cursor: activeTool === 'brush' || activeTool === 'eraser' ? 'crosshair' : 'pointer'
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
    />
  )
}
