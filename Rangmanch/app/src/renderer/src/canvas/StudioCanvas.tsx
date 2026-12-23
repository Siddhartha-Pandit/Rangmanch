import { useCallback, useEffect, useMemo, useRef, useState, type JSX, type PointerEvent } from 'react'
import type { Project, StrokePoint } from '../../../shared/schema'
import { WebGLCanvas, type RenderStroke } from './WebGLCanvas'

export interface StudioCanvasProps {
  project: Project
  activeLayerId: string
  activeTool: string
  brushColor: string
  brushSize: number
  brushOpacity: number
  onCommitStroke: (celId: string, points: StrokePoint[]) => { ok: boolean; error?: string }
  onDrawBlocked?: (message: string) => void
}

export function StudioCanvas({
  project,
  activeLayerId,
  activeTool,
  brushColor,
  brushSize,
  brushOpacity,
  onCommitStroke,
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
    for (const layerId of project.layerOrder) {
      const layer = project.layers[layerId]
      if (!layer || !layer.visible || layer.type !== 'drawing') {
        continue
      }
      const cel = Object.values(project.cels).find((c) => c.layerId === layerId)
      if (!cel) {
        continue
      }
      for (const actionId of cel.actionIds) {
        const action = project.actions[actionId]
        const points = project.strokePoints[actionId]
        if (!action || !points || action.type !== 'stroke') {
          continue
        }
        result.push({
          color: action.color,
          size: action.size,
          opacity: action.opacity * layer.opacity,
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
              color: brushColor,
              size: brushSize,
              opacity: brushOpacity / 100,
              points: activePointsRef.current
            }
          ]
        : committedStrokes

    renderer.render(project.width, project.height, project.background, allStrokes)
  }, [project.width, project.height, project.background, committedStrokes, brushColor, brushSize, brushOpacity, liveVersion])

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

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>): void => {
    if (activeTool !== 'brush' || !activeCelId) {
      return
    }
    const activeLayer = project.layers[activeLayerId]
    if (!activeLayer || activeLayer.locked || !activeLayer.visible) {
      onDrawBlocked?.('Unlock or show this layer to draw')
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    strokeStartMsRef.current = performance.now()
    activePointsRef.current = [toCanvasPoint(e)]
    setIsDrawing(true)
    setLiveVersion((v) => v + 1)
  }

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>): void => {
    if (!isDrawing) {
      return
    }
    activePointsRef.current.push(toCanvasPoint(e))
    setLiveVersion((v) => v + 1)
  }

  const finishStroke = (): void => {
    if (!isDrawing) {
      return
    }
    const points = [...activePointsRef.current]
    activePointsRef.current = []
    setIsDrawing(false)
    setLiveVersion((v) => v + 1)

    if (activeCelId && points.length > 0) {
      const res = onCommitStroke(activeCelId, points)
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
        cursor: activeTool === 'brush' ? 'crosshair' : 'default'
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
    />
  )
}
