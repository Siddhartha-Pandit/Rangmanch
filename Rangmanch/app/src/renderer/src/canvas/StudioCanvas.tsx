import { useCallback, useEffect, useMemo, useRef, useState, type JSX, type PointerEvent } from 'react'
import { evaluateCameraAtFrame, evaluateLayerAtFrame } from '../../../shared/keyframes'
import {
  boundsInsideRect,
  createEllipsePath,
  createPolygonPath,
  createRectPath,
  findNearestNodeSnap,
  findNearestSegmentHit,
  flattenSubpath,
  getOrientedPathsBounds,
  getPathBounds,
  getSelectionBoxGroups,
  hitTestPath,
  pathToSvgD,
  pointInPathFill,
  subpathToSvgD,
  transformPathData,
  type NodeSnapHit,
  type OrientedBounds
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
  scaleStrokeWidth?: boolean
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
  selectedPathIds?: string[]
  selectedNodeId?: string | null
  selectedNodeIds?: string[]
  selectedSegment?: { actionId: string; subpathIndex: number; segmentIndex: number } | null
  selectedTextId?: string | null
  onSelectBone?: (boneId: string) => void
  onSelectPath?: (pathId: string | null) => void
  onSelectPaths?: (pathIds: string[]) => void
  onSelectNode?: (nodeId: string | null) => void
  onSelectNodes?: (nodeIds: string[]) => void
  onSelectSegment?: (seg: { actionId: string; subpathIndex: number; segmentIndex: number } | null) => void
  onSelectText?: (textId: string | null) => void
  onPanChange?: (dx: number, dy: number) => void
  onOpenContextMenu?: (menu: {
    clientX: number
    clientY: number
    canvasX: number
    canvasY: number
    kind: 'node' | 'segment' | 'object' | 'empty'
    segmentT?: number
    targetIds?: string[]
  }) => void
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
  scaleStrokeWidth = true,
  viewZoom,
  viewPanX,
  viewPanY,
  viewRotationDeg,
  aiDrawingStroke = null,
  aiIsDrawing = false,
  manchMode = false,
  selectedBoneId = null,
  selectedPathId = null,
  selectedPathIds = [],
  selectedNodeId = null,
  selectedNodeIds = [],
  selectedSegment = null,
  selectedTextId = null,
  onSelectBone,
  onSelectPath,
  onSelectPaths,
  onSelectNode,
  onSelectNodes,
  onSelectSegment,
  onSelectText,
  onPanChange,
  onOpenContextMenu,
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
    | { kind: 'move-path'; pathIds: string[]; lastX: number; lastY: number }
    | {
        kind: 'scale-path'
        pathIds: string[]
        startPaths: Record<string, PathData>
        centerPivot: { x: number; y: number }
        oppositePivot: { x: number; y: number }
        startCorner: { x: number; y: number }
        boxAngleDeg: number
        lastScaleX: number
        lastScaleY: number
        lastPivotX: number
        lastPivotY: number
      }
    | {
        kind: 'rotate-path'
        pathIds: string[]
        startPaths: Record<string, PathData>
        centerPivot: { x: number; y: number }
        oppositePivot: { x: number; y: number }
        startAngleFromCenter: number
        startAngleFromOpposite: number
        lastDeg: number
        lastPivotX: number
        lastPivotY: number
      }
    | { kind: 'move-rotation-center'; pathIds: string[]; startX: number; startY: number; curX: number; curY: number }
    | { kind: 'move-node'; pathId: string; nodeId: string; nodeIds: string[]; part: 'anchor' | 'in' | 'out'; lastX: number; lastY: number }
    | { kind: 'bend-segment'; pathId: string; subpathIndex: number; segmentIndex: number; t: number; lastX: number; lastY: number }
    | { kind: 'marquee'; tool: 'arrow' | 'node'; startX: number; startY: number; curX: number; curY: number; additive: boolean }
    | null
  >(null)
  const [dragPreviewPaths, setDragPreviewPaths] = useState<Record<string, PathData> | null>(null)
  const lastPointerCanvasPtRef = useRef<{ x: number; y: number } | null>(null)
  const arrowClickToggleRef = useRef<{ wasSelected: boolean; startX: number; startY: number; moved: boolean } | null>(null)
  const [arrowMode, setArrowMode] = useState<'scale' | 'rotate'>('scale')
  const [multiRotationCenter, setMultiRotationCenter] = useState<{ x: number; y: number } | null>(null)
  const [draftRotationCenter, setDraftRotationCenter] = useState<{ x: number; y: number } | null>(null)
  const [spacePressed, setSpacePressed] = useState(false)
  const panDragRef = useRef<{ lastX: number; lastY: number } | null>(null)
  const [arrowCursor, setArrowCursor] = useState<string | null>(null)
  const [marqueeRect, setMarqueeRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null)
  const [hoverSegment, setHoverSegment] = useState<{ actionId: string; subpathIndex: number; segmentIndex: number } | null>(null)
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
          const rawPath = dragPreviewPaths?.[actionId] ?? project.paths?.[actionId]
          const celLayer = project.layers[cel.layerId]
          const rig = celLayer?.rigId ? project.rigs[celLayer.rigId] : undefined
          const weights = celLayer?.rigId ? project.weights[celLayer.rigId] ?? [] : []
          const pathData =
            rawPath && rig && weights.length > 0
              ? deformPathData(actionId, rawPath, rig, weights, project.keyframes, currentFrame)
              : rawPath
          if (pathData && !pathData.hidden) {
            if (pathData.fill && pathData.fill !== 'none') {
              const subpathPolygons = pathData.subpaths
                .map((sp) => flattenSubpath({ ...sp, closed: true }, [], 'round'))
                .filter((pts) => pts.length >= 3)
              if (subpathPolygons.length > 0) {
                result.push({
                  mode: 'vectorFill',
                  color: pathData.fill,
                  size: 1,
                  opacity: (pathData.stroke?.opacity ?? 1) * opacityScale,
                  points: [],
                  subpathPolygons
                })
              }
            }
            if (pathData.stroke && pathData.stroke.size > 0) {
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
  }, [project, currentFrame, onionSkin, dragPreviewPaths])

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
        const pathData = dragPreviewPaths?.[actionId] ?? project.paths?.[actionId]
        if (action?.type === 'path' && pathData && !pathData.hidden) {
          items.push({ actionId, celId: cel.id, path: pathData })
        }
      }
    }
    return items
  }, [project, currentFrame, dragPreviewPaths])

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
    const onSpaceDown = (e: globalThis.KeyboardEvent): void => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
      if (e.code === 'Space' && !e.repeat) {
        setSpacePressed(true)
      }
    }
    const onSpaceUp = (e: globalThis.KeyboardEvent): void => {
      if (e.code === 'Space') {
        setSpacePressed(false)
        panDragRef.current = null
      }
    }
    window.addEventListener('keydown', onSpaceDown)
    window.addEventListener('keyup', onSpaceUp)
    return () => {
      window.removeEventListener('keydown', onSpaceDown)
      window.removeEventListener('keyup', onSpaceUp)
    }
  }, [])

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

  const effectiveSelectedPathIds = useMemo(
    () => (selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []),
    [selectedPathIds, selectedPathId]
  )

  const selectionBoxEntries = useMemo<
    Array<{
      ids: string[]
      ob: OrientedBounds
      pivot: { x: number; y: number }
      rotHandle: { x: number; y: number }
    }>
  >(() => {
    const groups = getSelectionBoxGroups(project.paths, effectiveSelectedPathIds)
    const entries: Array<{
      ids: string[]
      ob: OrientedBounds
      pivot: { x: number; y: number }
      rotHandle: { x: number; y: number }
    }> = []
    const rotOffset = Math.max(24, project.height / 35)
    for (const ids of groups) {
      const paths = ids
        .map((id) => visiblePaths.find((v) => v.actionId === id)?.path)
        .filter((p): p is PathData => Boolean(p))
      if (paths.length === 0) continue
      const ob = getOrientedPathsBounds(paths)
      const rad = (ob.angleDeg * Math.PI) / 180
      const topMidX = (ob.corners[0].x + ob.corners[1].x) / 2
      const topMidY = (ob.corners[0].y + ob.corners[1].y) / 2
      const rotHandle = {
        x: topMidX + Math.sin(rad) * rotOffset,
        y: topMidY - Math.cos(rad) * rotOffset
      }
      const customPivot = paths.find((p) => Boolean(p.rotationCenter))?.rotationCenter
      const pivot =
        draftRotationCenter && ids.length === 1 && effectiveSelectedPathIds.length === 1
          ? draftRotationCenter
          : customPivot ?? { x: ob.cx, y: ob.cy }
      entries.push({ ids, ob, pivot, rotHandle })
    }
    return entries
  }, [project.paths, project.height, visiblePaths, effectiveSelectedPathIds, draftRotationCenter])

  const selectedPathsBounds = useMemo(() => {
    if (selectionBoxEntries.length === 0) return null
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const entry of selectionBoxEntries) {
      for (const c of entry.ob.corners) {
        if (c.x < minX) minX = c.x
        if (c.y < minY) minY = c.y
        if (c.x > maxX) maxX = c.x
        if (c.y > maxY) maxY = c.y
      }
    }
    return { minX, minY, maxX, maxY }
  }, [selectionBoxEntries])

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
    if (spacePressed && onPanChange) {
      e.currentTarget.setPointerCapture(e.pointerId)
      panDragRef.current = { lastX: e.clientX, lastY: e.clientY }
      setIsDrawing(true)
      return
    }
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
      // Fill closed vector paths directly on the path itself so fill + stroke share points & transform
      for (let i = visiblePaths.length - 1; i >= 0; i--) {
        const item = visiblePaths[i]!
        if (item.path.locked) continue
        if (pointInPathFill(item.path, pt.x, pt.y)) {
          const nextSubpaths = item.path.subpaths.map((sp) =>
            sp.nodes.length >= 3 ? { ...sp, closed: true } : sp
          )
          onCommand?.({
            type: 'path.update',
            payload: {
              actionId: item.actionId,
              path: {
                ...item.path,
                fill: brushColor,
                subpaths: nextSubpaths
              }
            }
          })
          return
        }
      }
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
      if (e.button === 2) return
      const pt = toCanvasPoint(e)
      const additive = e.shiftKey || e.ctrlKey || e.metaKey
      const handleThresh = Math.max(12, project.width / 100)

      // In rotate mode, check rotation center cross on each box entry first
      if (arrowMode === 'rotate' && selectionBoxEntries.length > 0) {
        for (const entry of selectionBoxEntries) {
          if (Math.hypot(pt.x - entry.pivot.x, pt.y - entry.pivot.y) <= handleThresh) {
            if (e.shiftKey) {
              setMultiRotationCenter(null)
              setDraftRotationCenter(null)
              onCommand?.({
                type: 'path.setRotationCenter',
                payload: { actionIds: entry.ids, x: null, y: null }
              })
              return
            }
            e.currentTarget.setPointerCapture(e.pointerId)
            pathDragRef.current = {
              kind: 'move-rotation-center',
              pathIds: [...entry.ids],
              startX: entry.pivot.x,
              startY: entry.pivot.y,
              curX: entry.pivot.x,
              curY: entry.pivot.y
            }
            setDraftRotationCenter(entry.pivot)
            setIsDrawing(true)
            return
          }
        }
      }

      // Check scale/rotate handles on each selection box
      if (selectionBoxEntries.length > 0) {
        const snapshotStartPaths = (): Record<string, PathData> => {
          const map: Record<string, PathData> = {}
          for (const id of effectiveSelectedPathIds) {
            const p = project.paths[id]
            if (p) map[id] = p
          }
          return map
        }
        for (const entry of selectionBoxEntries) {
          if (Math.hypot(pt.x - entry.rotHandle.x, pt.y - entry.rotHandle.y) <= handleThresh) {
            e.currentTarget.setPointerCapture(e.pointerId)
            const bottomMid = {
              x: (entry.ob.corners[2]!.x + entry.ob.corners[3]!.x) / 2,
              y: (entry.ob.corners[2]!.y + entry.ob.corners[3]!.y) / 2
            }
            lastPointerCanvasPtRef.current = pt
            pathDragRef.current = {
              kind: 'rotate-path',
              pathIds: [...effectiveSelectedPathIds],
              startPaths: snapshotStartPaths(),
              centerPivot: { x: entry.pivot.x, y: entry.pivot.y },
              oppositePivot: bottomMid,
              startAngleFromCenter: (Math.atan2(pt.y - entry.pivot.y, pt.x - entry.pivot.x) * 180) / Math.PI,
              startAngleFromOpposite: (Math.atan2(pt.y - bottomMid.y, pt.x - bottomMid.x) * 180) / Math.PI,
              lastDeg: 0,
              lastPivotX: entry.pivot.x,
              lastPivotY: entry.pivot.y
            }
            setIsDrawing(true)
            return
          }
          const cornerIdx = entry.ob.corners.findIndex(
            (c) => Math.hypot(pt.x - c.x, pt.y - c.y) <= handleThresh
          )
          if (cornerIdx !== -1) {
            e.currentTarget.setPointerCapture(e.pointerId)
            const grabbedCorner = entry.ob.corners[cornerIdx]!
            const oppCorner = entry.ob.corners[(cornerIdx + 2) % 4]!
            lastPointerCanvasPtRef.current = pt
            if (arrowMode === 'rotate') {
              pathDragRef.current = {
                kind: 'rotate-path',
                pathIds: [...effectiveSelectedPathIds],
                startPaths: snapshotStartPaths(),
                centerPivot: { x: entry.pivot.x, y: entry.pivot.y },
                oppositePivot: { x: oppCorner.x, y: oppCorner.y },
                startAngleFromCenter: (Math.atan2(pt.y - entry.pivot.y, pt.x - entry.pivot.x) * 180) / Math.PI,
                startAngleFromOpposite: (Math.atan2(pt.y - oppCorner.y, pt.x - oppCorner.x) * 180) / Math.PI,
                lastDeg: 0,
                lastPivotX: entry.pivot.x,
                lastPivotY: entry.pivot.y
              }
            } else {
              pathDragRef.current = {
                kind: 'scale-path',
                pathIds: [...effectiveSelectedPathIds],
                startPaths: snapshotStartPaths(),
                centerPivot: { x: entry.pivot.x, y: entry.pivot.y },
                oppositePivot: { x: oppCorner.x, y: oppCorner.y },
                startCorner: { x: grabbedCorner.x, y: grabbedCorner.y },
                boxAngleDeg: entry.ob.angleDeg,
                lastScaleX: 1,
                lastScaleY: 1,
                lastPivotX: e.shiftKey ? entry.pivot.x : oppCorner.x,
                lastPivotY: e.shiftKey ? entry.pivot.y : oppCorner.y
              }
            }
            setIsDrawing(true)
            return
          }
        }
      }

      const hitTol = Math.max(12, getSnapThreshold())
      for (let i = visiblePaths.length - 1; i >= 0; i--) {
        const item = visiblePaths[i]!
        if (hitTestPath(item.path, pt.x, pt.y, hitTol)) {
          const groupPeers = item.path.groupId
            ? visiblePaths.filter((v) => v.path.groupId === item.path.groupId).map((v) => v.actionId)
            : [item.actionId]
          const wasAlreadySelected = effectiveSelectedPathIds.includes(item.actionId)
          let nextSel: string[]
          if (additive) {
            nextSel = wasAlreadySelected
              ? effectiveSelectedPathIds.filter((id) => !groupPeers.includes(id))
              : [...new Set([...effectiveSelectedPathIds, ...groupPeers])]
            setArrowMode('scale')
            setMultiRotationCenter(null)
            arrowClickToggleRef.current = null
          } else if (wasAlreadySelected) {
            nextSel = effectiveSelectedPathIds
            arrowClickToggleRef.current = {
              wasSelected: true,
              startX: pt.x,
              startY: pt.y,
              moved: false
            }
          } else {
            nextSel = groupPeers
            setArrowMode('scale')
            setMultiRotationCenter(null)
            arrowClickToggleRef.current = null
          }
          onSelectPaths?.(nextSel)
          onSelectPath?.(nextSel[0] ?? null)
          onSelectNode?.(null)
          onSelectNodes?.([])
          if (nextSel.length > 0 && !additive) {
            e.currentTarget.setPointerCapture(e.pointerId)
            pathDragRef.current = { kind: 'move-path', pathIds: nextSel, lastX: pt.x, lastY: pt.y }
            setIsDrawing(true)
          }
          return
        }
      }

      if (!additive) {
        setArrowMode('scale')
        setMultiRotationCenter(null)
        onSelectPaths?.([])
        onSelectPath?.(null)
        onSelectNode?.(null)
        onSelectNodes?.([])
      }
      arrowClickToggleRef.current = null
      e.currentTarget.setPointerCapture(e.pointerId)
      pathDragRef.current = {
        kind: 'marquee',
        tool: 'arrow',
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y,
        additive
      }
      setMarqueeRect({ x: pt.x, y: pt.y, width: 0, height: 0 })
      setIsDrawing(true)
      return
    }

    if (activeTool === 'node') {
      if (e.button === 2) return
      const pt = toCanvasPoint(e)
      const additive = e.shiftKey || e.ctrlKey || e.metaKey
      const hitThreshold = Math.max(10, project.width / 120)
      if (selectedPathItem) {
        for (const sp of selectedPathItem.path.subpaths) {
          for (const node of sp.nodes) {
            const hasIn = Math.abs(node.inX) > 0.01 || Math.abs(node.inY) > 0.01
            const hasOut = Math.abs(node.outX) > 0.01 || Math.abs(node.outY) > 0.01
            if (hasIn && Math.hypot(node.x + node.inX - pt.x, node.y + node.inY - pt.y) <= hitThreshold) {
              onSelectNode?.(node.id)
              onSelectNodes?.([node.id])
              e.currentTarget.setPointerCapture(e.pointerId)
              pathDragRef.current = {
                kind: 'move-node',
                pathId: selectedPathItem.actionId,
                nodeId: node.id,
                nodeIds: [node.id],
                part: 'in',
                lastX: pt.x,
                lastY: pt.y
              }
              setIsDrawing(true)
              return
            }
            if (hasOut && Math.hypot(node.x + node.outX - pt.x, node.y + node.outY - pt.y) <= hitThreshold) {
              onSelectNode?.(node.id)
              onSelectNodes?.([node.id])
              e.currentTarget.setPointerCapture(e.pointerId)
              pathDragRef.current = {
                kind: 'move-node',
                pathId: selectedPathItem.actionId,
                nodeId: node.id,
                nodeIds: [node.id],
                part: 'out',
                lastX: pt.x,
                lastY: pt.y
              }
              setIsDrawing(true)
              return
            }
            if (Math.hypot(node.x - pt.x, node.y - pt.y) <= hitThreshold) {
              let nextNodes: string[]
              if (additive) {
                nextNodes = selectedNodeIds.includes(node.id)
                  ? selectedNodeIds.filter((id) => id !== node.id)
                  : [...selectedNodeIds, node.id]
              } else if (selectedNodeIds.includes(node.id)) {
                nextNodes = selectedNodeIds
              } else {
                nextNodes = [node.id]
              }
              onSelectNode?.(nextNodes[0] ?? null)
              onSelectNodes?.(nextNodes)
              onSelectSegment?.(null)
              if (nextNodes.length > 0) {
                e.currentTarget.setPointerCapture(e.pointerId)
                pathDragRef.current = {
                  kind: 'move-node',
                  pathId: selectedPathItem.actionId,
                  nodeId: node.id,
                  nodeIds: nextNodes,
                  part: 'anchor',
                  lastX: pt.x,
                  lastY: pt.y
                }
                setIsDrawing(true)
              }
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
        onSelectPaths?.([anyNodeHit.actionId])
        onSelectNode?.(anyNodeHit.node.id)
        onSelectNodes?.([anyNodeHit.node.id])
        onSelectSegment?.(null)
        e.currentTarget.setPointerCapture(e.pointerId)
        pathDragRef.current = {
          kind: 'move-node',
          pathId: anyNodeHit.actionId,
          nodeId: anyNodeHit.node.id,
          nodeIds: [anyNodeHit.node.id],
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
        onSelectPaths?.([segHit.actionId])
        onSelectNode?.(null)
        onSelectNodes?.([])
        onSelectSegment?.({
          actionId: segHit.actionId,
          subpathIndex: segHit.subpathIndex,
          segmentIndex: segHit.segmentIndex
        })
        e.currentTarget.setPointerCapture(e.pointerId)
        pathDragRef.current = {
          kind: 'bend-segment',
          pathId: segHit.actionId,
          subpathIndex: segHit.subpathIndex,
          segmentIndex: segHit.segmentIndex,
          t: segHit.t,
          lastX: pt.x,
          lastY: pt.y
        }
        setIsDrawing(true)
        return
      }
      if (!additive) {
        onSelectNode?.(null)
        onSelectNodes?.([])
        onSelectSegment?.(null)
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      pathDragRef.current = {
        kind: 'marquee',
        tool: 'node',
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y,
        additive
      }
      setMarqueeRect({ x: pt.x, y: pt.y, width: 0, height: 0 })
      setIsDrawing(true)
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

  const applyHandleDragPreview = useCallback(
    (
      drag: NonNullable<typeof pathDragRef.current>,
      pt: { x: number; y: number },
      ctrl: boolean,
      shift: boolean
    ): void => {
      if (drag.kind === 'scale-path') {
        const pivot = shift ? drag.centerPivot : drag.oppositePivot
        const rad = (-drag.boxAngleDeg * Math.PI) / 180
        const cos = Math.cos(rad)
        const sin = Math.sin(rad)
        const toLocal = (dx: number, dy: number) => ({
          x: dx * cos - dy * sin,
          y: dx * sin + dy * cos
        })
        const s0 = toLocal(drag.startCorner.x - pivot.x, drag.startCorner.y - pivot.y)
        const s1 = toLocal(pt.x - pivot.x, pt.y - pivot.y)
        let sx = Math.abs(s0.x) > 1e-3 ? s1.x / s0.x : 1
        let sy = Math.abs(s0.y) > 1e-3 ? s1.y / s0.y : 1
        sx = Math.max(0.02, Math.min(20, Math.abs(sx)))
        sy = Math.max(0.02, Math.min(20, Math.abs(sy)))
        if (ctrl) {
          const uniform = Math.abs(sx - 1) >= Math.abs(sy - 1) ? sx : sy
          sx = uniform
          sy = uniform
        }
        drag.lastScaleX = sx
        drag.lastScaleY = sy
        drag.lastPivotX = pivot.x
        drag.lastPivotY = pivot.y
        const preview: Record<string, PathData> = {}
        for (const id of drag.pathIds) {
          const sp = drag.startPaths[id]
          if (sp && !sp.locked) {
            preview[id] = transformPathData(sp, {
              scaleX: sx,
              scaleY: sy,
              pivotX: pivot.x,
              pivotY: pivot.y,
              scaleStrokeWidth
            })
          }
        }
        setDragPreviewPaths(preview)
      } else if (drag.kind === 'rotate-path') {
        const pivot = shift ? drag.oppositePivot : drag.centerPivot
        const startAng = shift ? drag.startAngleFromOpposite : drag.startAngleFromCenter
        const curAng = (Math.atan2(pt.y - pivot.y, pt.x - pivot.x) * 180) / Math.PI
        let deg = curAng - startAng
        if (ctrl) {
          deg = Math.round(deg / 15) * 15
        }
        drag.lastDeg = deg
        drag.lastPivotX = pivot.x
        drag.lastPivotY = pivot.y
        const preview: Record<string, PathData> = {}
        for (const id of drag.pathIds) {
          const sp = drag.startPaths[id]
          if (sp && !sp.locked) {
            preview[id] = transformPathData(sp, {
              rotationDeg: deg,
              pivotX: pivot.x,
              pivotY: pivot.y
            })
          }
        }
        setDragPreviewPaths(preview)
      }
    },
    [scaleStrokeWidth]
  )

  useEffect(() => {
    const onModChange = (e: KeyboardEvent): void => {
      if (e.key !== 'Control' && e.key !== 'Shift' && e.key !== 'Meta') return
      const drag = pathDragRef.current
      const pt = lastPointerCanvasPtRef.current
      if (!drag || !pt) return
      if (drag.kind === 'scale-path' || drag.kind === 'rotate-path') {
        applyHandleDragPreview(drag, pt, e.ctrlKey || e.metaKey, e.shiftKey)
      }
    }
    window.addEventListener('keydown', onModChange)
    window.addEventListener('keyup', onModChange)
    return () => {
      window.removeEventListener('keydown', onModChange)
      window.removeEventListener('keyup', onModChange)
    }
  }, [applyHandleDragPreview])

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>): void => {
    if (panDragRef.current && onPanChange) {
      const dx = e.clientX - panDragRef.current.lastX
      const dy = e.clientY - panDragRef.current.lastY
      panDragRef.current.lastX = e.clientX
      panDragRef.current.lastY = e.clientY
      onPanChange(dx, dy)
      return
    }
    const pt = toCanvasPoint(e)
    if (activeTool === 'arrow' && !isDrawing && selectionBoxEntries.length > 0) {
      const handleThresh = Math.max(12, project.width / 100)
      let nextCursor: string | null = null
      for (const entry of selectionBoxEntries) {
        if (Math.hypot(pt.x - entry.rotHandle.x, pt.y - entry.rotHandle.y) <= handleThresh) {
          nextCursor = 'grab'
          break
        }
        const cornerIdx = entry.ob.corners.findIndex(
          (c) => Math.hypot(pt.x - c.x, pt.y - c.y) <= handleThresh
        )
        if (cornerIdx !== -1) {
          if (arrowMode === 'rotate') {
            nextCursor = 'grab'
          } else {
            const baseAngle = (cornerIdx === 0 || cornerIdx === 2 ? 45 : 135) + entry.ob.angleDeg
            const norm = ((baseAngle % 180) + 180) % 180
            if (norm < 22.5 || norm >= 157.5) nextCursor = 'ew-resize'
            else if (norm < 67.5) nextCursor = 'nwse-resize'
            else if (norm < 112.5) nextCursor = 'ns-resize'
            else nextCursor = 'nesw-resize'
          }
          break
        }
      }
      if (nextCursor !== arrowCursor) setArrowCursor(nextCursor)
    } else if (arrowCursor) {
      setArrowCursor(null)
    }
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

    if (activeTool === 'node' && !isDrawing) {
      const segHit = findNearestSegmentHit(
        visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
        pt.x,
        pt.y,
        getSnapThreshold()
      )
      if (segHit) {
        setHoverSegment({
          actionId: segHit.actionId,
          subpathIndex: segHit.subpathIndex,
          segmentIndex: segHit.segmentIndex
        })
      } else if (hoverSegment) {
        setHoverSegment(null)
      }
    } else if (hoverSegment) {
      setHoverSegment(null)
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
      if (drag.kind === 'marquee') {
        drag.curX = pt.x
        drag.curY = pt.y
        setMarqueeRect({
          x: Math.min(drag.startX, pt.x),
          y: Math.min(drag.startY, pt.y),
          width: Math.abs(pt.x - drag.startX),
          height: Math.abs(pt.y - drag.startY)
        })
        return
      }
      if (drag.kind === 'scale-path') {
        lastPointerCanvasPtRef.current = pt
        applyHandleDragPreview(drag, pt, e.ctrlKey || e.metaKey, e.shiftKey)
        return
      }
      if (drag.kind === 'move-rotation-center') {
        let nx = pt.x
        let ny = pt.y
        const snapThresh = getSnapThreshold()
        let snapped = false
        if (selectedPathsBounds) {
          const b = selectedPathsBounds
          const snapTargets = [
            { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 },
            { x: b.minX, y: b.minY },
            { x: b.maxX, y: b.minY },
            { x: b.maxX, y: b.maxY },
            { x: b.minX, y: b.maxY }
          ]
          for (const st of snapTargets) {
            if (Math.hypot(st.x - pt.x, st.y - pt.y) <= snapThresh) {
              nx = st.x
              ny = st.y
              snapped = true
              break
            }
          }
        }
        if (!snapped) {
          const nodeSnap = findNearestNodeSnap(
            visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
            pt.x,
            pt.y,
            snapThresh
          )
          if (nodeSnap) {
            nx = nodeSnap.node.x
            ny = nodeSnap.node.y
            snapped = true
          }
        }
        drag.curX = nx
        drag.curY = ny
        setDraftRotationCenter({ x: nx, y: ny })
        updateSnapHighlight(snapped ? { x: nx, y: ny } : null)
        return
      }
      if (drag.kind === 'rotate-path') {
        lastPointerCanvasPtRef.current = pt
        applyHandleDragPreview(drag, pt, e.ctrlKey || e.metaKey, e.shiftKey)
        return
      }
      if (drag.kind === 'bend-segment') {
        const dx = pt.x - drag.lastX
        const dy = pt.y - drag.lastY
        if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
          drag.lastX = pt.x
          drag.lastY = pt.y
          onCommand?.({
            type: 'path.segmentBend',
            payload: {
              actionId: drag.pathId,
              subpathIndex: drag.subpathIndex,
              segmentIndex: drag.segmentIndex,
              t: drag.t,
              dx,
              dy
            }
          })
        }
        return
      }
      const dx = pt.x - drag.lastX
      const dy = pt.y - drag.lastY
      if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
        if (
          arrowClickToggleRef.current &&
          Math.hypot(pt.x - arrowClickToggleRef.current.startX, pt.y - arrowClickToggleRef.current.startY) > 4
        ) {
          arrowClickToggleRef.current.moved = true
        }
        drag.lastX = pt.x
        drag.lastY = pt.y
        if (drag.kind === 'move-path') {
          onCommand?.({ type: 'path.transform', payload: { actionIds: drag.pathIds, dx, dy } })
          if (multiRotationCenter) {
            setMultiRotationCenter({ x: multiRotationCenter.x + dx, y: multiRotationCenter.y + dy })
          }
        } else if (drag.part === 'anchor' && drag.nodeIds.length > 1) {
          onCommand?.({
            type: 'path.nodesMove',
            payload: { actionId: drag.pathId, nodeIds: drag.nodeIds, dx, dy }
          })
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
    if (panDragRef.current) {
      panDragRef.current = null
      setIsDrawing(false)
      return
    }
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
      if (drag.kind === 'scale-path') {
        setDragPreviewPaths(null)
        lastPointerCanvasPtRef.current = null
        if (Math.abs(drag.lastScaleX - 1) > 0.002 || Math.abs(drag.lastScaleY - 1) > 0.002) {
          onCommand?.({
            type: 'path.transform',
            payload: {
              actionIds: drag.pathIds,
              scaleX: drag.lastScaleX,
              scaleY: drag.lastScaleY,
              pivotX: drag.lastPivotX,
              pivotY: drag.lastPivotY,
              scaleStrokeWidth
            }
          })
        }
        pathDragRef.current = null
        setIsDrawing(false)
        return
      }
      if (drag.kind === 'rotate-path') {
        setDragPreviewPaths(null)
        lastPointerCanvasPtRef.current = null
        if (Math.abs(drag.lastDeg) > 0.05) {
          onCommand?.({
            type: 'path.rotateAroundCenter',
            payload: {
              actionIds: drag.pathIds,
              rotationDeg: drag.lastDeg,
              pivotX: drag.lastPivotX,
              pivotY: drag.lastPivotY
            }
          })
        }
        pathDragRef.current = null
        setIsDrawing(false)
        return
      }
      if (drag.kind === 'move-rotation-center') {
        if (drag.pathIds.length === 1) {
          onCommand?.({
            type: 'path.setRotationCenter',
            payload: { actionIds: drag.pathIds, x: drag.curX, y: drag.curY }
          })
        } else {
          setMultiRotationCenter({ x: drag.curX, y: drag.curY })
        }
        setDraftRotationCenter(null)
        updateSnapHighlight(null)
        pathDragRef.current = null
        setIsDrawing(false)
        return
      }
      if (drag.kind === 'move-path' && arrowClickToggleRef.current?.wasSelected && !arrowClickToggleRef.current.moved) {
        setArrowMode((m) => (m === 'scale' ? 'rotate' : 'scale'))
        arrowClickToggleRef.current = null
        pathDragRef.current = null
        setIsDrawing(false)
        return
      }
      arrowClickToggleRef.current = null
      if (drag.kind === 'marquee') {
        const rect = {
          x: Math.min(drag.startX, drag.curX),
          y: Math.min(drag.startY, drag.curY),
          width: Math.abs(drag.curX - drag.startX),
          height: Math.abs(drag.curY - drag.startY)
        }
        if (rect.width > 4 || rect.height > 4) {
          if (drag.tool === 'arrow') {
            const hitIds = visiblePaths
              .filter((v) => boundsInsideRect(getPathBounds(v.path), rect))
              .map((v) => v.actionId)
            const nextIds = drag.additive
              ? [...new Set([...effectiveSelectedPathIds, ...hitIds])]
              : hitIds
            onSelectPaths?.(nextIds)
            onSelectPath?.(nextIds[0] ?? null)
          } else if (selectedPathItem) {
            const hitNodes = selectedPathItem.path.subpaths
              .flatMap((sp) => sp.nodes)
              .filter(
                (n) =>
                  n.x >= rect.x &&
                  n.x <= rect.x + rect.width &&
                  n.y >= rect.y &&
                  n.y <= rect.y + rect.height
              )
              .map((n) => n.id)
            const nextNodes = drag.additive
              ? [...new Set([...selectedNodeIds, ...hitNodes])]
              : hitNodes
            onSelectNodes?.(nextNodes)
            onSelectNode?.(nextNodes[0] ?? null)
          }
        }
        setMarqueeRect(null)
        pathDragRef.current = null
        setIsDrawing(false)
        return
      }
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
        onSelectPaths?.([targ.actionId])
        onSelectNode?.(targ.node.id)
        onSelectNodes?.([targ.node.id])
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
        background: project.background ?? '#FFFFFF'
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
            spacePressed
              ? panDragRef.current
                ? 'grabbing'
                : 'grab'
              : arrowCursor
                ? arrowCursor
                : activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'selection'
                  ? 'crosshair'
                  : 'pointer'
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        onContextMenu={(e) => {
          // On macOS, Ctrl+click fires contextmenu with button === 0; let it act as Ctrl+click selection
          if (e.ctrlKey && e.button === 0) {
            return
          }
          if (activeTool === 'pen' && penNodesRef.current.length >= 2) {
            e.preventDefault()
            commitPenDraft(false)
            return
          }
          if (!onOpenContextMenu) return
          e.preventDefault()
          const canvas = canvasRef.current
          if (!canvas) return
          const rect = canvas.getBoundingClientRect()
          const cx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * project.width
          const cy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * project.height
          const thresh = getSnapThreshold()

          if (activeTool === 'node') {
            const nodeHit = findNearestNodeSnap(
              visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
              cx,
              cy,
              Math.max(10, project.width / 120)
            )
            if (nodeHit) {
              if (!selectedNodeIds.includes(nodeHit.node.id)) {
                onSelectPath?.(nodeHit.actionId)
                onSelectPaths?.([nodeHit.actionId])
                onSelectNode?.(nodeHit.node.id)
                onSelectNodes?.([nodeHit.node.id])
              }
              onOpenContextMenu({
                clientX: e.clientX,
                clientY: e.clientY,
                canvasX: cx,
                canvasY: cy,
                kind: 'node'
              })
              return
            }
            const segHit = findNearestSegmentHit(
              visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
              cx,
              cy,
              thresh
            )
            if (segHit) {
              onSelectPath?.(segHit.actionId)
              onSelectPaths?.([segHit.actionId])
              onSelectNode?.(null)
              onSelectNodes?.([])
              onSelectSegment?.({
                actionId: segHit.actionId,
                subpathIndex: segHit.subpathIndex,
                segmentIndex: segHit.segmentIndex
              })
              onOpenContextMenu({
                clientX: e.clientX,
                clientY: e.clientY,
                canvasX: cx,
                canvasY: cy,
                kind: 'segment',
                segmentT: segHit.t
              })
              return
            }
          }

          const hitTol = Math.max(12, getSnapThreshold())
          for (let i = visiblePaths.length - 1; i >= 0; i--) {
            const item = visiblePaths[i]!
            if (hitTestPath(item.path, cx, cy, hitTol)) {
              const groupPeers = item.path.groupId
                ? visiblePaths.filter((v) => v.path.groupId === item.path.groupId).map((v) => v.actionId)
                : [item.actionId]
              if (!effectiveSelectedPathIds.includes(item.actionId)) {
                onSelectPath?.(groupPeers[0] ?? item.actionId)
                onSelectPaths?.(groupPeers)
              }
              onOpenContextMenu({
                clientX: e.clientX,
                clientY: e.clientY,
                canvasX: cx,
                canvasY: cy,
                kind: 'object',
                targetIds: effectiveSelectedPathIds.includes(item.actionId)
                  ? effectiveSelectedPathIds
                  : groupPeers
              })
              return
            }
          }

          onOpenContextMenu({
            clientX: e.clientX,
            clientY: e.clientY,
            canvasX: cx,
            canvasY: cy,
            kind: 'empty'
          })
        }}
        onDoubleClick={(e) => {
          if (activeTool === 'pen' && activeCelId && penNodesRef.current.length >= 2) {
            commitPenDraft(false)
            return
          }
          if (activeTool === 'node') {
            const canvas = canvasRef.current
            if (!canvas) return
            const rect = canvas.getBoundingClientRect()
            const cx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * project.width
            const cy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * project.height
            const segHit = findNearestSegmentHit(
              visiblePaths.map((v) => ({ actionId: v.actionId, path: v.path })),
              cx,
              cy,
              getSnapThreshold()
            )
            if (segHit) {
              const newId = globalThis.crypto.randomUUID()
              onCommand?.({
                type: 'path.nodeInsert',
                payload: {
                  actionId: segHit.actionId,
                  subpathIndex: segHit.subpathIndex,
                  segmentIndex: segHit.segmentIndex,
                  t: segHit.t,
                  newNodeId: newId
                }
              })
              onSelectPath?.(segHit.actionId)
              onSelectPaths?.([segHit.actionId])
              onSelectNode?.(newId)
              onSelectNodes?.([newId])
            }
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

      {/* Vector path fills are rendered in WebGLCanvas before strokes so strokes cleanly cover fill edges */}

      {marqueeRect ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          data-testid="marquee-selection-box"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          <rect
            x={marqueeRect.x}
            y={marqueeRect.y}
            width={marqueeRect.width}
            height={marqueeRect.height}
            fill="rgba(31, 78, 154, 0.12)"
            stroke="#1F4E9A"
            strokeWidth={Math.max(1.5, project.width / 700)}
            strokeDasharray="6 4"
          />
        </svg>
      ) : null}

      {activeTool === 'node' && (hoverSegment || selectedSegment) ? (
        <svg
          viewBox={`0 0 ${project.width} ${project.height}`}
          data-testid="segment-highlight-overlay"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none'
          }}
        >
          {(() => {
            const target = hoverSegment ?? selectedSegment!
            const pItem = visiblePaths.find((v) => v.actionId === target.actionId)
            const sp = pItem?.path.subpaths[target.subpathIndex]
            if (!sp || sp.nodes.length < 2) return null
            const n0 = sp.nodes[target.segmentIndex]
            const n1 = sp.nodes[(target.segmentIndex + 1) % sp.nodes.length]
            if (!n0 || !n1) return null
            const d = `M ${n0.x} ${n0.y} C ${n0.x + n0.outX} ${n0.y + n0.outY}, ${n1.x + n1.inX} ${n1.y + n1.inY}, ${n1.x} ${n1.y}`
            return (
              <path
                d={d}
                fill="none"
                stroke="#3B82F6"
                strokeOpacity={0.75}
                strokeWidth={Math.max(4, project.width / 320)}
                strokeLinecap="round"
              />
            )
          })()}
        </svg>
      ) : null}

      {((activeTool === 'arrow' && selectedPathsBounds) || (activeTool === 'node' && selectedPathItem)) ? (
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
          {selectedPathItem ? (
            <path
              d={pathToSvgD(selectedPathItem.path)}
              fill="none"
              stroke="#1F4E9A"
              strokeWidth={Math.max(1.5, project.width / 800)}
            />
          ) : null}
          {activeTool === 'arrow' && selectionBoxEntries.length > 0
            ? selectionBoxEntries.map((entry) => {
                const { ob, pivot, rotHandle, ids } = entry
                const hr = Math.max(5, project.width / 240)
                const crossSize = Math.max(8, project.width / 140)
                const topMidX = (ob.corners[0].x + ob.corners[1].x) / 2
                const topMidY = (ob.corners[0].y + ob.corners[1].y) / 2
                const ptsAttr = ob.corners.map((c) => `${c.x},${c.y}`).join(' ')
                return (
                  <g key={ids.join(',')} data-testid="arrow-transform-box">
                    <polygon
                      points={ptsAttr}
                      fill="none"
                      stroke="#1F4E9A"
                      strokeWidth={Math.max(1.5, project.width / 800)}
                      strokeDasharray="6 4"
                    />
                    <line
                      x1={topMidX}
                      y1={topMidY}
                      x2={rotHandle.x}
                      y2={rotHandle.y}
                      stroke="#1F4E9A"
                      strokeWidth={Math.max(1, project.width / 900)}
                    />
                    <circle
                      cx={rotHandle.x}
                      cy={rotHandle.y}
                      r={hr}
                      fill="#FFFFFF"
                      stroke="#1F4E9A"
                      strokeWidth={1.5}
                      data-testid="arrow-rotate-handle"
                    />
                    {ob.corners.map((c, idx) =>
                      arrowMode === 'rotate' ? (
                        <circle
                          key={idx}
                          cx={c.x}
                          cy={c.y}
                          r={hr}
                          fill="#FFFFFF"
                          stroke="#B4233C"
                          strokeWidth={1.5}
                          data-testid="arrow-rotate-corner-handle"
                        />
                      ) : (
                        <rect
                          key={idx}
                          x={c.x - hr}
                          y={c.y - hr}
                          width={hr * 2}
                          height={hr * 2}
                          transform={`rotate(${ob.angleDeg} ${c.x} ${c.y})`}
                          fill="#FFFFFF"
                          stroke="#1F4E9A"
                          strokeWidth={1.5}
                          data-testid="arrow-scale-corner-handle"
                        />
                      )
                    )}
                    {arrowMode === 'rotate' ? (
                      <g data-testid="rotation-center-cross">
                        <line
                          x1={pivot.x - crossSize}
                          y1={pivot.y}
                          x2={pivot.x + crossSize}
                          y2={pivot.y}
                          stroke="#B4233C"
                          strokeWidth={2}
                        />
                        <line
                          x1={pivot.x}
                          y1={pivot.y - crossSize}
                          x2={pivot.x}
                          y2={pivot.y + crossSize}
                          stroke="#B4233C"
                          strokeWidth={2}
                        />
                        <circle
                          cx={pivot.x}
                          cy={pivot.y}
                          r={crossSize * 0.45}
                          fill="none"
                          stroke="#B4233C"
                          strokeWidth={1.5}
                        />
                      </g>
                    ) : null}
                  </g>
                )
              })
            : null}
          {activeTool === 'node' && selectedPathItem
            ? selectedPathItem.path.subpaths.flatMap((sp) =>
                sp.nodes.map((node) => {
                  const isSel = node.id === selectedNodeId || selectedNodeIds.includes(node.id)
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
