import { useCallback, useEffect, useMemo, useRef, useState, type JSX, type PointerEvent } from 'react'
import { evaluateCameraAtFrame, evaluateLayerAtFrame } from '../../../shared/keyframes'
import {
  createEllipsePath,
  createPolygonPath,
  createRectPath,
  findNearestNodeSnap,
  findNearestSegmentHit,
  flattenSubpath,
  getPathBounds,
  hitTestPath,
  pathToSvgD,
  subpathToSvgD,
  type NodeSnapHit
} from '../../../shared/paths'
import { computeWorldBones, deformPathData, deformStrokePoints } from '../../../shared/rigging'
import { extractPlanarRegions, pointInPolygon, type PlanarRegion } from '../../../shared/vectorOps'
import type { PathData, PathNode, Project, StrokePoint, TextData } from '../../../shared/schema'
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
  selectedPathId?: string | null
  selectedNodeId?: string | null
  selectedSegment?: { actionId: string; subpathIndex: number; segmentIndex: number } | null
  selectedTextId?: string | null
  onSelectBone?: (boneId: string) => void
  onSelectPath?: (pathId: string | null) => void
  onSelectNode?: (nodeId: string | null) => void
  onSelectSegment?: (seg: { actionId: string; subpathIndex: number; segmentIndex: number } | null) => void
  onSelectText?: (textId: string | null) => void
  onCommand?: (command: unknown) => { ok: boolean; error?: string }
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
  selectedPathId = null,
  selectedNodeId = null,
  selectedSegment = null,
  selectedTextId = null,
  onSelectBone,
  onSelectPath,
  onSelectNode,
  onSelectSegment,
  onSelectText,
  onCommand,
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
  const pathDragRef = useRef<
    | { kind: 'move-path'; pathId: string; lastX: number; lastY: number }
    | { kind: 'move-node'; pathId: string; nodeId: string; part: 'anchor' | 'in' | 'out'; lastX: number; lastY: number }
    | null
  >(null)
  const penNodesRef = useRef<PathNode[]>([])
  const penDragNodeIdxRef = useRef<number | null>(null)
  const penContinuingRef = useRef<{ actionId: string; subpathIndex: number } | null>(null)
  const penFinishOnReleaseRef = useRef<boolean>(false)
  const nodeMergeTargetRef = useRef<NodeSnapHit | null>(null)
  const snapPosRef = useRef<{ x: number; y: number } | null>(null)
  const [snapHighlightPos, setSnapHighlightPos] = useState<{ x: number; y: number } | null>(null)
  const brushCursorSvgRef = useRef<SVGSVGElement | null>(null)
  const brushCursorCircle1Ref = useRef<SVGCircleElement | null>(null)
  const brushCursorCircle2Ref = useRef<SVGCircleElement | null>(null)
  const penPreviewLineRef = useRef<SVGLineElement | null>(null)
  const liveRafRef = useRef<number | null>(null)
  const shapeDragRef = useRef<{
    kind: 'rectangle' | 'ellipse' | 'polygon'
    startX: number
    startY: number
    curX: number
    curY: number
    shift: boolean
  } | null>(null)
  const [isDrawing, setIsDrawing] = useState(false)
  const [, setLiveVersion] = useState(0)
  const [hoverRegionIdx, setHoverRegionIdx] = useState<number | null>(null)
  const shapeBuilderPtsRef = useRef<Array<{ x: number; y: number; alt: boolean }>>([])

  const updateSnapHighlight = useCallback((next: { x: number; y: number } | null): void => {
    const prev = snapPosRef.current
    if (
      (prev === null && next === null) ||
      (prev !== null && next !== null && prev.x === next.x && prev.y === next.y)
    ) {
      return
    }
    snapPosRef.current = next
    setSnapHighlightPos(next)
  }, [])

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
        if (action.type === 'path') {
          const rawPath = project.paths?.[actionId]
          const celLayer = project.layers[cel.layerId]
          const rig = celLayer?.rigId ? project.rigs[celLayer.rigId] : undefined
          const weights = celLayer?.rigId ? project.weights[celLayer.rigId] ?? [] : []
          const pathData =
            rawPath && rig && weights.length > 0
              ? deformPathData(actionId, rawPath, rig, weights, project.keyframes, currentFrame)
              : rawPath
          if (pathData && pathData.stroke && pathData.stroke.size > 0) {
            for (const sp of pathData.subpaths) {
              const pts = flattenSubpath(sp, pathData.widthProfile, pathData.stroke.ends)
              if (pts.length >= 2) {
                result.push({
                  mode: 'stroke',
                  brushId: pathData.stroke.brushId,
                  seed: pathData.stroke.seed,
                  color: pathData.stroke.color,
                  size: pathData.stroke.size,
                  opacity: pathData.stroke.opacity * opacityScale,
                  points: pts
                })
              }
            }
          }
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

  const visiblePaths = useMemo<Array<{ actionId: string; celId: string; path: PathData }>>(() => {
    const items: Array<{ actionId: string; celId: string; path: PathData }> = []
    for (let i = 0; i < project.layerOrder.length; i++) {
      const layerId = project.layerOrder[i]!
      const layer = project.layers[layerId]
      if (!layer || !layer.visible || layer.type !== 'drawing') continue
      if (currentFrame < layer.startFrame || currentFrame >= layer.startFrame + layer.duration) continue
      const parentGroup = layer.parentId ? project.layers[layer.parentId] : undefined
      if (parentGroup && !parentGroup.visible) continue
      const cel = Object.values(project.cels).find(
        (c) =>
          c.layerId === layerId &&
          currentFrame >= c.startFrame &&
          currentFrame < c.startFrame + c.holdFrames
      )
      if (!cel) continue
      for (const actionId of cel.actionIds) {
        const action = project.actions[actionId]
        const pathData = project.paths?.[actionId]
        if (action?.type === 'path' && pathData) {
          items.push({ actionId, celId: cel.id, path: pathData })
        }
      }
    }
    return items
  }, [project, currentFrame])

  const getSnapThreshold = useCallback((): number => {
    const rect = canvasRef.current?.getBoundingClientRect()
    const scale = rect && rect.width > 0 ? project.width / rect.width : 1
    return Math.max(4, 8 * scale)
  }, [project.width])

  const commitPenDraft = useCallback(
    (closed: boolean): void => {
      const nodes = penNodesRef.current
      if (!activeCelId || nodes.length < 2) {
        penNodesRef.current = []
        penDragNodeIdxRef.current = null
        penContinuingRef.current = null
        updateSnapHighlight(null)
        setLiveVersion((v) => v + 1)
        return
      }
      const cont = penContinuingRef.current
      if (cont) {
        const existing = project.paths[cont.actionId]
        if (existing) {
          const nextSubpaths = [...existing.subpaths]
          nextSubpaths[cont.subpathIndex] = { closed, nodes: [...nodes] }
          onCommand?.({
            type: 'path.update',
            payload: { actionId: cont.actionId, path: { ...existing, subpaths: nextSubpaths } }
          })
          onSelectPath?.(cont.actionId)
        }
      } else {
        const actionId = globalThis.crypto.randomUUID()
        const res = onCommand?.({
          type: 'path.add',
          payload: {
            actionId,
            celId: activeCelId,
            path: {
              subpaths: [{ closed, nodes: [...nodes] }],
              stroke: {
                brushId: activeBrushId,
                color: brushColor,
                size: toolSize,
                opacity: toolOpacity / 100,
                seed: 0,
                ends: 'round'
              },
              fill: null,
              widthProfile: []
            }
          }
        })
        if (res?.ok) onSelectPath?.(actionId)
      }
      penNodesRef.current = []
      penDragNodeIdxRef.current = null
      penContinuingRef.current = null
      updateSnapHighlight(null)
      setLiveVersion((v) => v + 1)
    },
    [activeCelId, activeBrushId, brushColor, onCommand, onSelectPath, project.paths, toolOpacity, toolSize, updateSnapHighlight]
  )

  useEffect(() => {
    if (activeTool !== 'pen') {
      updateSnapHighlight(null)
      return
    }
    const onKeyDown = (e: globalThis.KeyboardEvent): void => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (e.key === 'Backspace' && penNodesRef.current.length > 0) {
        e.preventDefault()
        penNodesRef.current = penNodesRef.current.slice(0, -1)
        penDragNodeIdxRef.current = null
        setLiveVersion((v) => v + 1)
      } else if (e.key === 'Enter' && penNodesRef.current.length >= 2) {
        e.preventDefault()
        commitPenDraft(false)
      } else if (e.key === 'Escape' && penNodesRef.current.length > 0) {
        e.preventDefault()
        penNodesRef.current = []
        penDragNodeIdxRef.current = null
        penContinuingRef.current = null
        updateSnapHighlight(null)
        setLiveVersion((v) => v + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeTool, commitPenDraft, updateSnapHighlight])

  const selectedPathItem = useMemo(
    () => visiblePaths.find((item) => item.actionId === selectedPathId) ?? null,
    [visiblePaths, selectedPathId]
  )

  const planarRegions = useMemo<PlanarRegion[]>(() => {
    if (
      activeTool !== 'shapeBuilder' &&
      activeTool !== 'livePaint' &&
      Object.keys(project.regionFills).length === 0
    ) {
      return []
    }
    return extractPlanarRegions(visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })))
  }, [activeTool, visiblePaths, project.regionFills])

  const visibleTexts = useMemo<Array<{ actionId: string; celId: string; text: TextData }>>(() => {
    const items: Array<{ actionId: string; celId: string; text: TextData }> = []
    for (const layerId of project.layerOrder) {
      const layer = project.layers[layerId]
      if (!layer || !layer.visible || layer.type !== 'drawing') continue
      if (currentFrame < layer.startFrame || currentFrame >= layer.startFrame + layer.duration) continue
      const cel = Object.values(project.cels).find(
        (c) =>
          c.layerId === layerId &&
          currentFrame >= c.startFrame &&
          currentFrame < c.startFrame + c.holdFrames
      )
      if (!cel) continue
      for (const actionId of cel.actionIds) {
        const textData = project.texts?.[actionId]
        if (textData) items.push({ actionId, celId: cel.id, text: textData })
      }
    }
    return items
  }, [project, currentFrame])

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

  const renderLiveCanvas = useCallback((): void => {
    const renderer = rendererRef.current
    if (!renderer) {
      return
    }
    const baseStrokes: RenderStroke[] = aiDrawingStroke && aiDrawingStroke.points.length > 0
      ? [
          ...committedStrokes,
          {
            mode: 'stroke',
            color: aiDrawingStroke.color,
            size: aiDrawingStroke.size,
            opacity: aiDrawingStroke.opacity,
            points: aiDrawingStroke.points
          }
        ]
      : committedStrokes
    const liveStroke: RenderStroke | null =
      activePointsRef.current.length > 0
        ? {
            mode: activeTool === 'eraser' ? 'erase' : activeTool === 'smudge' ? 'smudge' : 'stroke',
            brushId: activeBrushId,
            seed: 1,
            color: brushColor,
            size: toolSize,
            opacity: toolOpacity / 100,
            points: activePointsRef.current
          }
        : null
    renderer.renderScene(project.width, project.height, project.background, baseStrokes, liveStroke)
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
    toolOpacity
  ])

  const scheduleLiveRender = useCallback((): void => {
    if (liveRafRef.current !== null) return
    liveRafRef.current = window.requestAnimationFrame(() => {
      liveRafRef.current = null
      renderLiveCanvas()
    })
  }, [renderLiveCanvas])

  useEffect(() => {
    renderLiveCanvas()
  }, [renderLiveCanvas])

  useEffect(() => {
    return () => {
      if (liveRafRef.current !== null) {
        window.cancelAnimationFrame(liveRafRef.current)
      }
    }
  }, [])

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

    if (activeTool === 'arrow') {
      const pt = toCanvasPoint(e)
      for (let i = visiblePaths.length - 1; i >= 0; i--) {
        const item = visiblePaths[i]!
        if (hitTestPath(item.path, pt.x, pt.y, 12)) {
          onSelectPath?.(item.actionId)
          onSelectNode?.(null)
          e.currentTarget.setPointerCapture(e.pointerId)
          pathDragRef.current = { kind: 'move-path', pathId: item.actionId, lastX: pt.x, lastY: pt.y }
          setIsDrawing(true)
          return
        }
      }
      onSelectPath?.(null)
      onSelectNode?.(null)
      return
    }

    if (activeTool === 'node') {
      const pt = toCanvasPoint(e)
      const hitThreshold = Math.max(10, project.width / 120)
      if (selectedPathItem) {
        for (const sp of selectedPathItem.path.subpaths) {
          for (const node of sp.nodes) {
            const hasIn = Math.abs(node.inX) > 0.01 || Math.abs(node.inY) > 0.01
            const hasOut = Math.abs(node.outX) > 0.01 || Math.abs(node.outY) > 0.01
            if (hasIn && Math.hypot(node.x + node.inX - pt.x, node.y + node.inY - pt.y) <= hitThreshold) {
              onSelectNode?.(node.id)
              e.currentTarget.setPointerCapture(e.pointerId)
              pathDragRef.current = {
                kind: 'move-node',
                pathId: selectedPathItem.actionId,
                nodeId: node.id,
                part: 'in',
                lastX: pt.x,
                lastY: pt.y
              }
              setIsDrawing(true)
              return
            }
            if (hasOut && Math.hypot(node.x + node.outX - pt.x, node.y + node.outY - pt.y) <= hitThreshold) {
              onSelectNode?.(node.id)
              e.currentTarget.setPointerCapture(e.pointerId)
              pathDragRef.current = {
                kind: 'move-node',
                pathId: selectedPathItem.actionId,
                nodeId: node.id,
                part: 'out',
                lastX: pt.x,
                lastY: pt.y
              }
              setIsDrawing(true)
              return
            }
            if (Math.hypot(node.x - pt.x, node.y - pt.y) <= hitThreshold) {
              onSelectNode?.(node.id)
              onSelectSegment?.(null)
              e.currentTarget.setPointerCapture(e.pointerId)
              pathDragRef.current = {
                kind: 'move-node',
                pathId: selectedPathItem.actionId,
                nodeId: node.id,
                part: 'anchor',
                lastX: pt.x,
                lastY: pt.y
              }
              setIsDrawing(true)
              return
            }
          }
        }
      }
      const anyNodeHit = findNearestNodeSnap(
        visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
        pt.x,
        pt.y,
        hitThreshold
      )
      if (anyNodeHit) {
        onSelectPath?.(anyNodeHit.actionId)
        onSelectNode?.(anyNodeHit.node.id)
        onSelectSegment?.(null)
        e.currentTarget.setPointerCapture(e.pointerId)
        pathDragRef.current = {
          kind: 'move-node',
          pathId: anyNodeHit.actionId,
          nodeId: anyNodeHit.node.id,
          part: 'anchor',
          lastX: pt.x,
          lastY: pt.y
        }
        setIsDrawing(true)
        return
      }
      const segHit = findNearestSegmentHit(
        visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
        pt.x,
        pt.y,
        getSnapThreshold()
      )
      if (segHit) {
        onSelectPath?.(segHit.actionId)
        onSelectNode?.(null)
        onSelectSegment?.({
          actionId: segHit.actionId,
          subpathIndex: segHit.subpathIndex,
          segmentIndex: segHit.segmentIndex
        })
        return
      }
      for (let i = visiblePaths.length - 1; i >= 0; i--) {
        const item = visiblePaths[i]!
        if (hitTestPath(item.path, pt.x, pt.y, 12)) {
          onSelectPath?.(item.actionId)
          onSelectNode?.(null)
          onSelectSegment?.(null)
          return
        }
      }
      onSelectNode?.(null)
      onSelectSegment?.(null)
      return
    }

    if (activeTool === 'text' && activeCelId) {
      const pt = toCanvasPoint(e)
      const hitText = visibleTexts.find((item) => {
        const w = Math.max(40, item.text.content.length * item.text.size * 0.6)
        const h = item.text.size * 1.2
        return pt.x >= item.text.x - 20 && pt.x <= item.text.x + w && pt.y >= item.text.y - h && pt.y <= item.text.y + 20
      })
      if (hitText) {
        onSelectText?.(hitText.actionId)
        return
      }
      const actionId = globalThis.crypto.randomUUID()
      const res = onCommand?.({
        type: 'text.add',
        payload: {
          actionId,
          celId: activeCelId,
          text: {
            content: 'रङ्गमञ्च',
            fontId: 'Mukta',
            size: Math.max(24, Math.min(120, toolSize * 3)),
            x: pt.x,
            y: pt.y,
            spacing: 0,
            align: 'left',
            color: brushColor
          }
        }
      })
      if (res?.ok) onSelectText?.(actionId)
      return
    }

    if (activeTool === 'livePaint' && activeCelId) {
      const pt = toCanvasPoint(e)
      const hit = planarRegions.find((r) => pointInPolygon(pt, r.polygon))
      if (hit && hit.sourcePathIds.length > 0) {
        onCommand?.({
          type: 'regionFill.add',
          payload: {
            pathIds: hit.sourcePathIds,
            x: hit.interior.x,
            y: hit.interior.y,
            color: brushColor
          }
        })
      }
      return
    }

    if (activeTool === 'shapeBuilder' && activeCelId) {
      const pt = toCanvasPoint(e)
      e.currentTarget.setPointerCapture(e.pointerId)
      shapeBuilderPtsRef.current = [{ x: pt.x, y: pt.y, alt: e.altKey }]
      setIsDrawing(true)
      return
    }

    if (activeTool === 'pen' && activeCelId) {
      if (e.button === 2) {
        if (penNodesRef.current.length >= 2) commitPenDraft(false)
        return
      }
      const activeLayer = project.layers[activeLayerId]
      if (!activeLayer || activeLayer.locked || !activeLayer.visible) {
        onDrawBlocked?.('Unlock or show this layer to draw')
        return
      }
      const pt = toCanvasPoint(e)
      const snapThresh = getSnapThreshold()
      const nodes = penNodesRef.current

      // 1. Click first node of current draft -> close shape with one node
      if (nodes.length >= 2 && Math.hypot(nodes[0]!.x - pt.x, nodes[0]!.y - pt.y) <= snapThresh) {
        commitPenDraft(true)
        return
      }

      // 2. Snap to any existing node
      const nodeSnap = findNearestNodeSnap(
        visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
        pt.x,
        pt.y,
        snapThresh
      )

      if (nodes.length === 0 && nodeSnap) {
        if (nodeSnap.isEndpoint) {
          // End node: continue the same line
          const sp = project.paths[nodeSnap.actionId]!.subpaths[nodeSnap.subpathIndex]!
          const ordered =
            nodeSnap.nodeIndex === sp.nodes.length - 1
              ? [...sp.nodes]
              : [...sp.nodes]
                  .reverse()
                  .map((n) => ({ ...n, inX: n.outX, inY: n.outY, outX: n.inX, outY: n.inY }))
          penNodesRef.current = ordered
          penContinuingRef.current = { actionId: nodeSnap.actionId, subpathIndex: nodeSnap.subpathIndex }
          penDragNodeIdxRef.current = ordered.length - 1
          e.currentTarget.setPointerCapture(e.pointerId)
          setIsDrawing(true)
          setLiveVersion((v) => v + 1)
          return
        }
        // Middle node: start a new branch sharing that point
        const branchNode: PathNode = {
          id: globalThis.crypto.randomUUID(),
          x: nodeSnap.node.x,
          y: nodeSnap.node.y,
          inX: 0,
          inY: 0,
          outX: 0,
          outY: 0,
          kind: 'corner'
        }
        penNodesRef.current = [branchNode]
        penDragNodeIdxRef.current = 0
        e.currentTarget.setPointerCapture(e.pointerId)
        setIsDrawing(true)
        setLiveVersion((v) => v + 1)
        return
      }

      // 3. Starting on a segment of an existing line -> insert node there and start from it
      if (nodes.length === 0 && !nodeSnap) {
        const segHit = findNearestSegmentHit(
          visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
          pt.x,
          pt.y,
          snapThresh
        )
        if (segHit) {
          const insertedId = globalThis.crypto.randomUUID()
          onCommand?.({
            type: 'path.nodeInsert',
            payload: {
              actionId: segHit.actionId,
              subpathIndex: segHit.subpathIndex,
              segmentIndex: segHit.segmentIndex,
              t: segHit.t,
              newNodeId: insertedId
            }
          })
          const branchNode: PathNode = {
            id: globalThis.crypto.randomUUID(),
            x: segHit.x,
            y: segHit.y,
            inX: 0,
            inY: 0,
            outX: 0,
            outY: 0,
            kind: 'corner'
          }
          penNodesRef.current = [branchNode]
          penDragNodeIdxRef.current = 0
          e.currentTarget.setPointerCapture(e.pointerId)
          setIsDrawing(true)
          setLiveVersion((v) => v + 1)
          return
        }
      }

      const targetX = nodeSnap ? nodeSnap.node.x : pt.x
      const targetY = nodeSnap ? nodeSnap.node.y : pt.y
      const newNode: PathNode = {
        id: globalThis.crypto.randomUUID(),
        x: targetX,
        y: targetY,
        inX: 0,
        inY: 0,
        outX: 0,
        outY: 0,
        kind: 'corner'
      }
      penNodesRef.current = [...nodes, newNode]
      penDragNodeIdxRef.current = penNodesRef.current.length - 1
      penFinishOnReleaseRef.current = Boolean(nodeSnap && nodes.length >= 1)
      e.currentTarget.setPointerCapture(e.pointerId)
      setIsDrawing(true)
      setLiveVersion((v) => v + 1)
      return
    }

    if ((activeTool === 'rect' || activeTool === 'ellipse' || activeTool === 'polygon') && activeCelId) {
      const activeLayer = project.layers[activeLayerId]
      if (!activeLayer || activeLayer.locked || !activeLayer.visible) {
        onDrawBlocked?.('Unlock or show this layer to draw')
        return
      }
      const pt = toCanvasPoint(e)
      e.currentTarget.setPointerCapture(e.pointerId)
      shapeDragRef.current = {
        kind: activeTool === 'rect' ? 'rectangle' : activeTool,
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y,
        shift: e.shiftKey
      }
      setIsDrawing(true)
      setLiveVersion((v) => v + 1)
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
    scheduleLiveRender()
  }

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>): void => {
    const pt = toCanvasPoint(e)
    if (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge') {
      if (brushCursorSvgRef.current) {
        brushCursorSvgRef.current.style.display = 'block'
        brushCursorCircle1Ref.current?.setAttribute('cx', String(pt.x))
        brushCursorCircle1Ref.current?.setAttribute('cy', String(pt.y))
        brushCursorCircle2Ref.current?.setAttribute('cx', String(pt.x))
        brushCursorCircle2Ref.current?.setAttribute('cy', String(pt.y))
      }
    } else if (brushCursorSvgRef.current) {
      brushCursorSvgRef.current.style.display = 'none'
    }

    if (activeTool === 'pen' && !isDrawing && penNodesRef.current.length > 0) {
      const thresh = getSnapThreshold()
      const draftFirst = penNodesRef.current.length >= 2 ? penNodesRef.current[0]! : null
      let targetX = pt.x
      let targetY = pt.y
      if (draftFirst && Math.hypot(draftFirst.x - pt.x, draftFirst.y - pt.y) <= thresh) {
        targetX = draftFirst.x
        targetY = draftFirst.y
        updateSnapHighlight({ x: draftFirst.x, y: draftFirst.y })
      } else {
        const snap = findNearestNodeSnap(
          visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
          pt.x,
          pt.y,
          thresh
        )
        if (snap) {
          targetX = snap.node.x
          targetY = snap.node.y
          updateSnapHighlight({ x: snap.node.x, y: snap.node.y })
        } else {
          updateSnapHighlight(null)
        }
      }
      if (penPreviewLineRef.current) {
        penPreviewLineRef.current.style.display = 'block'
        penPreviewLineRef.current.setAttribute('x2', String(targetX))
        penPreviewLineRef.current.setAttribute('y2', String(targetY))
      }
    } else if (activeTool === 'pen' && !isDrawing) {
      const snap = findNearestNodeSnap(
        visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
        pt.x,
        pt.y,
        getSnapThreshold()
      )
      updateSnapHighlight(snap ? { x: snap.node.x, y: snap.node.y } : null)
    }

    if (activeTool === 'shapeBuilder' && !isDrawing) {
      const idx = planarRegions.findIndex((r) => pointInPolygon(pt, r.polygon))
      if (idx !== hoverRegionIdx) setHoverRegionIdx(idx === -1 ? null : idx)
    }

    if (!isDrawing) {
      return
    }
    if (activeTool === 'shapeBuilder' && shapeBuilderPtsRef.current.length > 0) {
      shapeBuilderPtsRef.current.push({ x: pt.x, y: pt.y, alt: e.altKey })
      return
    }
    if (pathDragRef.current) {
      const drag = pathDragRef.current
      const dx = pt.x - drag.lastX
      const dy = pt.y - drag.lastY
      if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
        drag.lastX = pt.x
        drag.lastY = pt.y
        if (drag.kind === 'move-path') {
          onCommand?.({ type: 'path.transform', payload: { actionId: drag.pathId, dx, dy } })
        } else {
          const targetNode = selectedPathItem?.path.subpaths
            .flatMap((sp) => sp.nodes)
            .find((n) => n.id === drag.nodeId)
          if (targetNode) {
            if (drag.part === 'anchor') {
              onCommand?.({
                type: 'path.nodeMove',
                payload: { actionId: drag.pathId, nodeId: drag.nodeId, x: targetNode.x + dx, y: targetNode.y + dy }
              })
              // Check if dragging an endpoint onto another endpoint to merge
              const draggedPath = project.paths[drag.pathId]
              const isDraggedEnd = draggedPath?.subpaths.some(
                (sp) => !sp.closed && (sp.nodes[0]?.id === drag.nodeId || sp.nodes[sp.nodes.length - 1]?.id === drag.nodeId)
              )
              if (isDraggedEnd) {
                const snap = findNearestNodeSnap(
                  visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
                  pt.x,
                  pt.y,
                  getSnapThreshold(),
                  drag.nodeId
                )
                if (snap && snap.isEndpoint) {
                  nodeMergeTargetRef.current = snap
                  updateSnapHighlight({ x: snap.node.x, y: snap.node.y })
                } else {
                  nodeMergeTargetRef.current = null
                  updateSnapHighlight(null)
                }
              }
            } else if (drag.part === 'in') {
              onCommand?.({
                type: 'path.nodeMove',
                payload: { actionId: drag.pathId, nodeId: drag.nodeId, inX: targetNode.inX + dx, inY: targetNode.inY + dy }
              })
            } else {
              onCommand?.({
                type: 'path.nodeMove',
                payload: { actionId: drag.pathId, nodeId: drag.nodeId, outX: targetNode.outX + dx, outY: targetNode.outY + dy }
              })
            }
          }
        }
      }
      return
    }
    if (penDragNodeIdxRef.current !== null) {
      const idx = penDragNodeIdxRef.current
      const node = penNodesRef.current[idx]
      if (node) {
        const dx = pt.x - node.x
        const dy = pt.y - node.y
        if (Math.hypot(dx, dy) > 3) {
          const next = [...penNodesRef.current]
          next[idx] = { ...node, kind: 'smooth', outX: dx, outY: dy, inX: -dx, inY: -dy }
          penNodesRef.current = next
          setLiveVersion((v) => v + 1)
        }
      }
      return
    }
    if (shapeDragRef.current) {
      shapeDragRef.current = {
        ...shapeDragRef.current,
        curX: pt.x,
        curY: pt.y,
        shift: e.shiftKey
      }
      setLiveVersion((v) => v + 1)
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
    scheduleLiveRender()
  }

  const finishStroke = (): void => {
    if (!isDrawing) {
      return
    }
    if (activeTool === 'shapeBuilder' && activeCelId && shapeBuilderPtsRef.current.length > 0) {
      const pts = shapeBuilderPtsRef.current
      const isAlt = pts[0]!.alt
      onCommand?.({
        type: 'shapeBuilder.apply',
        payload: {
          celId: activeCelId,
          mode: isAlt ? 'delete' : pts.length > 2 ? 'merge' : 'fill',
          points: pts.map((p) => ({ x: p.x, y: p.y })),
          color: brushColor
        }
      })
      shapeBuilderPtsRef.current = []
      setIsDrawing(false)
      return
    }
    if (pathDragRef.current) {
      const drag = pathDragRef.current
      if (drag.kind === 'move-node' && drag.part === 'anchor' && nodeMergeTargetRef.current && activeCelId) {
        const targ = nodeMergeTargetRef.current
        onCommand?.({
          type: 'path.mergeEndNodes',
          payload: {
            celId: activeCelId,
            draggedActionId: drag.pathId,
            draggedNodeId: drag.nodeId,
            targetActionId: targ.actionId,
            targetNodeId: targ.node.id
          }
        })
        onSelectPath?.(targ.actionId)
        onSelectNode?.(targ.node.id)
      }
      nodeMergeTargetRef.current = null
      updateSnapHighlight(null)
      pathDragRef.current = null
      setIsDrawing(false)
      return
    }
    if (penDragNodeIdxRef.current !== null) {
      penDragNodeIdxRef.current = null
      setIsDrawing(false)
      if (penFinishOnReleaseRef.current) {
        penFinishOnReleaseRef.current = false
        commitPenDraft(false)
      }
      return
    }
    if (shapeDragRef.current) {
      const sd = shapeDragRef.current
      let w = sd.curX - sd.startX
      let h = sd.curY - sd.startY
      if (sd.shift) {
        const side = Math.max(Math.abs(w), Math.abs(h))
        w = (w >= 0 ? 1 : -1) * side
        h = (h >= 0 ? 1 : -1) * side
      }
      if (activeCelId && (Math.abs(w) >= 2 || Math.abs(h) >= 2)) {
        onCommand?.({
          type: 'shape.add',
          payload: {
            celId: activeCelId,
            shape: sd.kind,
            x: sd.startX,
            y: sd.startY,
            width: w,
            height: h,
            sides: 6,
            stroke: {
              brushId: activeBrushId,
              color: brushColor,
              size: toolSize,
              opacity: toolOpacity / 100,
              seed: 0,
              ends: 'round'
            },
            fill: null
          }
        })
      }
      shapeDragRef.current = null
      setIsDrawing(false)
      setLiveVersion((v) => v + 1)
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
        width={Math.min(project.width, 1600)}
        height={Math.min(project.height, 1600)}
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
        onContextMenu={(e) => {
          if (activeTool === 'pen' && penNodesRef.current.length >= 2) {
            e.preventDefault()
            commitPenDraft(false)
          }
        }}
        onDoubleClick={() => {
          if (activeTool === 'pen' && activeCelId && penNodesRef.current.length >= 2) {
            commitPenDraft(false)
          }
        }}
        onPointerLeave={() => {
          if (brushCursorSvgRef.current) {
            brushCursorSvgRef.current.style.display = 'none'
          }
          if (penPreviewLineRef.current) {
            penPreviewLineRef.current.style.display = 'none'
          }
        }}
      />

      {activeTool === 'pen' && penNodesRef.current.length > 0 ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          data-testid="pen-draft-overlay"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          {penNodesRef.current.length >= 2 ? (
            <path
              d={subpathToSvgD({ closed: false, nodes: penNodesRef.current })}
              fill="none"
              stroke={brushColor}
              strokeWidth={Math.max(1.5, toolSize)}
              strokeOpacity={toolOpacity / 100}
            />
          ) : null}
          <line
            ref={penPreviewLineRef}
            data-testid="pen-preview-line"
            x1={penNodesRef.current[penNodesRef.current.length - 1]!.x}
            y1={penNodesRef.current[penNodesRef.current.length - 1]!.y}
            x2={penNodesRef.current[penNodesRef.current.length - 1]!.x}
            y2={penNodesRef.current[penNodesRef.current.length - 1]!.y}
            stroke="#1F4E9A"
            strokeWidth={Math.max(1.5, project.width / 700)}
            strokeDasharray="6 4"
            style={{ display: 'none' }}
          />
          {penNodesRef.current.map((n, idx) => (
            <circle
              key={n.id}
              cx={n.x}
              cy={n.y}
              r={Math.max(4, project.width / 260)}
              fill={idx === 0 ? '#1F4E9A' : '#FFFFFF'}
              stroke="#1F4E9A"
              strokeWidth={1.5}
            />
          ))}
        </svg>
      ) : null}

      {snapHighlightPos ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          data-testid="node-snap-ring"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          <circle
            cx={snapHighlightPos.x}
            cy={snapHighlightPos.y}
            r={Math.max(7, project.width / 150)}
            fill="rgba(31, 78, 154, 0.25)"
            stroke="#1F4E9A"
            strokeWidth={2}
          />
        </svg>
      ) : null}

      {shapeDragRef.current ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          data-testid="shape-draft-overlay"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          {(() => {
            const sd = shapeDragRef.current!
            let w = sd.curX - sd.startX
            let h = sd.curY - sd.startY
            if (sd.shift) {
              const side = Math.max(Math.abs(w), Math.abs(h))
              w = (w >= 0 ? 1 : -1) * side
              h = (h >= 0 ? 1 : -1) * side
            }
            const stroke = {
              brushId: activeBrushId,
              color: brushColor,
              size: toolSize,
              opacity: toolOpacity / 100,
              seed: 0,
              ends: 'round' as const
            }
            const preview =
              sd.kind === 'rectangle'
                ? createRectPath(sd.startX, sd.startY, w, h, stroke, null, () => 'p')
                : sd.kind === 'ellipse'
                  ? createEllipsePath(sd.startX, sd.startY, w, h, stroke, null, () => 'p')
                  : createPolygonPath(sd.startX, sd.startY, w, h, 6, stroke, null, () => 'p')
            return (
              <path
                d={pathToSvgD(preview)}
                fill="none"
                stroke={brushColor}
                strokeWidth={Math.max(1.5, toolSize)}
                strokeDasharray="6 4"
              />
            )
          })()}
        </svg>
      ) : null}

      {Object.keys(project.regionFills).length > 0 && planarRegions.length > 0 ? (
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
          {Object.values(project.regionFills).map((rf) => {
            const region =
              planarRegions.find((r) => pointInPolygon({ x: rf.x, y: rf.y }, r.polygon)) ??
              planarRegions.find((r) => rf.pathIds.every((pid) => r.sourcePathIds.includes(pid)))
            if (!region) return null
            return (
              <polygon
                key={rf.id}
                points={region.polygon.map((p) => `${p.x},${p.y}`).join(' ')}
                fill={rf.color}
              />
            )
          })}
        </svg>
      ) : null}

      {activeTool === 'shapeBuilder' && hoverRegionIdx !== null && planarRegions[hoverRegionIdx] ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          data-testid="shape-builder-highlight"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          <polygon
            points={planarRegions[hoverRegionIdx]!.polygon.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="rgba(31, 78, 154, 0.22)"
            stroke="#1F4E9A"
            strokeWidth={Math.max(2, project.width / 450)}
          />
        </svg>
      ) : null}

      {visibleTexts.length > 0 ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          data-testid="text-layer-overlay"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          {visibleTexts.map((item) => {
            const t = item.text
            const anchor = t.align === 'center' ? 'middle' : t.align === 'right' ? 'end' : 'start'
            const isSel = item.actionId === selectedTextId
            return (
              <g key={item.actionId}>
                <text
                  x={t.x}
                  y={t.y}
                  fill={t.color}
                  fontSize={t.size}
                  fontFamily={t.fontId === 'Mukta' ? "'Mukta', sans-serif" : t.fontId}
                  letterSpacing={t.spacing}
                  textAnchor={anchor}
                >
                  {t.content}
                </text>
                {isSel ? (
                  <circle
                    cx={t.x}
                    cy={t.y}
                    r={Math.max(4, project.width / 260)}
                    fill="#1F4E9A"
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                ) : null}
              </g>
            )
          })}
        </svg>
      ) : null}

      {visiblePaths.some((p) => p.path.fill && p.path.fill !== 'none') ? (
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
          {visiblePaths.map((item) =>
            item.path.fill && item.path.fill !== 'none' ? (
              <path
                key={item.actionId}
                d={pathToSvgD(item.path)}
                fill={item.path.fill}
                fillRule="evenodd"
                opacity={item.path.stroke?.opacity ?? 1}
              />
            ) : null
          )}
        </svg>
      ) : null}

      {(activeTool === 'arrow' || activeTool === 'node') && selectedPathItem ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          data-testid="vector-path-overlay"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          <path
            d={pathToSvgD(selectedPathItem.path)}
            fill="none"
            stroke="#1F4E9A"
            strokeWidth={Math.max(1.5, project.width / 800)}
          />
          {activeTool === 'arrow'
            ? (() => {
                const b = getPathBounds(selectedPathItem.path)
                return (
                  <rect
                    x={b.minX}
                    y={b.minY}
                    width={Math.max(4, b.maxX - b.minX)}
                    height={Math.max(4, b.maxY - b.minY)}
                    fill="none"
                    stroke="#1F4E9A"
                    strokeWidth={Math.max(1, project.width / 900)}
                    strokeDasharray="6 4"
                  />
                )
              })()
            : null}
          {activeTool === 'node'
            ? selectedPathItem.path.subpaths.flatMap((sp) =>
                sp.nodes.map((node) => {
                  const isSel = node.id === selectedNodeId
                  const r = Math.max(4, project.width / 260)
                  const hr = Math.max(3, project.width / 340)
                  const hasIn = Math.abs(node.inX) > 0.01 || Math.abs(node.inY) > 0.01
                  const hasOut = Math.abs(node.outX) > 0.01 || Math.abs(node.outY) > 0.01
                  return (
                    <g key={node.id}>
                      {hasIn ? (
                        <>
                          <line
                            x1={node.x}
                            y1={node.y}
                            x2={node.x + node.inX}
                            y2={node.y + node.inY}
                            stroke="#7FA8EE"
                            strokeWidth={Math.max(1, project.width / 1000)}
                          />
                          <circle cx={node.x + node.inX} cy={node.y + node.inY} r={hr} fill="#FFFFFF" stroke="#1F4E9A" strokeWidth={1.5} />
                        </>
                      ) : null}
                      {hasOut ? (
                        <>
                          <line
                            x1={node.x}
                            y1={node.y}
                            x2={node.x + node.outX}
                            y2={node.y + node.outY}
                            stroke="#7FA8EE"
                            strokeWidth={Math.max(1, project.width / 1000)}
                          />
                          <circle cx={node.x + node.outX} cy={node.y + node.outY} r={hr} fill="#FFFFFF" stroke="#1F4E9A" strokeWidth={1.5} />
                        </>
                      ) : null}
                      {node.kind === 'corner' ? (
                        <rect
                          x={node.x - r}
                          y={node.y - r}
                          width={r * 2}
                          height={r * 2}
                          fill={isSel ? '#1F4E9A' : '#FFFFFF'}
                          stroke="#1F4E9A"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={r}
                          fill={isSel ? '#1F4E9A' : '#FFFFFF'}
                          stroke="#1F4E9A"
                          strokeWidth={1.5}
                        />
                      )}
                    </g>
                  )
                })
              )
            : null}
        </svg>
      ) : null}

      {activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'smudge' ? (
        <svg
          ref={brushCursorSvgRef}
          viewBox={`0 0 ${project.width} ${project.height}`}
          data-testid="brush-cursor-ring"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            display: 'none'
          }}
        >
          <circle
            ref={brushCursorCircle1Ref}
            cx={0}
            cy={0}
            r={Math.max(2, toolSize / 2)}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.75}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <circle
            ref={brushCursorCircle2Ref}
            cx={0}
            cy={0}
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
