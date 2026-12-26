import {
  Bone,
  Bot,
  Brush,
  Circle,
  Combine,
  Droplet,
  Eraser,
  Hexagon,
  Home,
  Lasso,
  Layers as LayersIcon,
  Maximize2,
  MousePointer,
  MousePointer2,
  PaintBucket,
  PaintRoller,
  Palette,
  PanelBottomClose,
  PenTool,
  Redo2,
  RotateCw,
  Square,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut
} from 'lucide-react'
import { useEffect, useState, type JSX } from 'react'
import type { McpActionLogEntry } from '../../../main/mcp/server'
import type { RangmanchBridge } from '../../../preload/index'
import { BUILTIN_BRUSHES } from '../../../shared/brushes'
import { findNeighboringSegments, fitPathFromPoints } from '../../../shared/paths'
import { DEFAULT_SHORTCUT_MAP, matchesShortcutEvent } from '../../../shared/shortcuts'
import type { PathData, Project, StrokePoint } from '../../../shared/schema'
import type { SelectionShape } from '../../../shared/selection'
import { StudioCanvas, type SelectionToolMode } from '../canvas/StudioCanvas'
import { AIActivityPanel } from '../components/AIActivityPanel'
import { BrushLibraryPanel } from '../components/BrushLibraryPanel'
import { ColorPickerPanel } from '../components/ColorPickerPanel'
import { ExportDialog } from '../components/ExportDialog'
import { LayersPanel } from '../components/LayersPanel'
import { SettingsDialog } from '../components/SettingsDialog'
import { Button, Dialog, Input, Panel, SliderWithInput, ToolButton } from '../components/ui'
import { NewProjectDialog } from '../screens/NewProjectDialog'
import type { ThemeMode } from '../theme/tokens'
import './StudioShell.css'

import { TimelinePanel } from '../components/TimelinePanel'

export type StudioTool =
  | 'arrow'
  | 'node'
  | 'pen'
  | 'rect'
  | 'ellipse'
  | 'polygon'
  | 'shapeBuilder'
  | 'livePaint'
  | 'text'
  | 'brush'
  | 'eraser'
  | 'smudge'
  | 'fill'
  | 'selection'
  | 'eyedropper'

export interface StudioShellProps {
  theme: ThemeMode
  onToggleTheme: () => void
  onGoHome: () => void
  project: Project
  assetDataUrls: Record<string, string>
  activeLayerId: string
  activeBrushId: string
  currentFrame: number
  isPlaying: boolean
  loopPlayback: boolean
  onionSkin: boolean
  brushColor: string
  brushSize: number
  brushOpacity: number
  eraserSize: number
  eraserOpacity: number
  eraserMode: 'partial' | 'whole'
  recentColors: string[]
  savedSwatches: string[]
  canUndo: boolean
  canRedo: boolean
  isDirty: boolean
  autoSaveEnabled: boolean
  onToggleAutoSave: () => void
  onOpenProject: () => void
  onSave: (forceSaveAs?: boolean) => void
  onImportMedia: () => void
  onDropMediaPath: (filePath: string) => void
  onSelectLayer: (layerId: string) => void
  onSelectBrush: (brushId: string) => void
  onSelectFrame: (frame: number) => void
  onTogglePlay: () => void
  onToggleLoop: () => void
  onToggleOnionSkin: () => void
  onRecordAudio: () => void
  isRecordingAudio: boolean
  externalError?: string | null
  aiConnected?: boolean
  aiPaused?: boolean
  aiIsDrawing?: boolean
  aiDrawingStroke?: {
    color: string
    size: number
    opacity: number
    points: StrokePoint[]
  } | null
  aiLogs?: McpActionLogEntry[]
  onToggleAiPause?: () => void
  onStopAi?: () => void
  onDisconnectAi?: () => void
  onCommand: (command: unknown) => { ok: boolean; error?: string }
  onChangeColor: (hex: string) => void
  onSaveSwatch: (hex: string) => void
  onChangeBrushSize: (size: number) => void
  onChangeBrushOpacity: (opacity: number) => void
  onChangeEraserSize: (size: number) => void
  onChangeEraserOpacity: (opacity: number) => void
  onChangeEraserMode: (mode: 'partial' | 'whole') => void
  onUndo: () => void
  onRedo: () => void
  onCommitStroke: (
    celId: string,
    brushSize: number,
    brushOpacity: number,
    points: StrokePoint[]
  ) => { ok: boolean; error?: string }
  onCommitErase: (
    celId: string,
    eraserSize: number,
    eraserOpacity: number,
    points: StrokePoint[]
  ) => { ok: boolean; error?: string }
  onRemoveStroke: (celId: string, actionId: string) => { ok: boolean; error?: string }
}

export function StudioShell({
  theme,
  onToggleTheme,
  onGoHome,
  project,
  assetDataUrls,
  activeLayerId,
  activeBrushId,
  currentFrame,
  isPlaying,
  loopPlayback,
  onionSkin,
  brushColor,
  brushSize,
  brushOpacity,
  eraserSize,
  eraserOpacity,
  eraserMode,
  recentColors,
  savedSwatches,
  canUndo,
  canRedo,
  isDirty,
  autoSaveEnabled,
  onToggleAutoSave,
  onOpenProject,
  onSave,
  onImportMedia,
  onDropMediaPath,
  onSelectLayer,
  onSelectBrush,
  onSelectFrame,
  onTogglePlay,
  onToggleLoop,
  onToggleOnionSkin,
  onRecordAudio,
  isRecordingAudio,
  externalError,
  aiConnected = false,
  aiPaused = false,
  aiIsDrawing = false,
  aiDrawingStroke = null,
  aiLogs = [],
  onToggleAiPause,
  onStopAi,
  onDisconnectAi,
  onCommand,
  onChangeColor,
  onSaveSwatch,
  onChangeBrushSize,
  onChangeBrushOpacity,
  onChangeEraserSize,
  onChangeEraserOpacity,
  onChangeEraserMode,
  onUndo,
  onRedo,
  onCommitStroke,
  onCommitErase,
  onRemoveStroke
}: StudioShellProps): JSX.Element {
  const [activeTool, setActiveTool] = useState<StudioTool>('brush')
  const [rightPanelMode, setRightPanelMode] = useState<'layers' | 'color' | 'brushes' | 'ai' | null>('layers')
  const [newProjectOpen, setNewProjectOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [manchMode, setManchMode] = useState(false)
  const [selectedBoneId, setSelectedBoneId] = useState<string | null>(null)
  const [selectedPathId, setSelectedPathId] = useState<string | null>(null)
  const [selectedPathIds, setSelectedPathIds] = useState<string[]>([])
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([])
  const [selectedSegment, setSelectedSegment] = useState<{
    actionId: string
    subpathIndex: number
    segmentIndex: number
  } | null>(null)
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null)
  const [clipboardPaths, setClipboardPaths] = useState<PathData[]>([])
  const [shortcutMap, setShortcutMap] = useState<Record<string, string>>(DEFAULT_SHORTCUT_MAP)
  const [contextMenu, setContextMenu] = useState<{
    clientX: number
    clientY: number
    canvasX: number
    canvasY: number
    kind: 'node' | 'segment' | 'object' | 'empty'
    segmentT?: number
    targetIds?: string[]
  } | null>(null)
  const [previousColor, setPreviousColor] = useState(brushColor)
  const [timelineOpen, setTimelineOpen] = useState(true)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [selectionMode, setSelectionMode] = useState<SelectionToolMode>('rectangle')
  const [selectionShape, setSelectionShape] = useState<SelectionShape | null>(null)
  const [fillGapSize, setFillGapSize] = useState(4)
  const [scaleStrokeWidth, setScaleStrokeWidth] = useState(true)
  const [pendingOpenFill, setPendingOpenFill] = useState<{
    celId: string
    x: number
    y: number
  } | null>(null)
  const [viewZoom, setViewZoom] = useState(1)
  const [viewPanX, setViewPanX] = useState(0)
  const [viewPanY, setViewPanY] = useState(0)
  const [viewRotationDeg, setViewRotationDeg] = useState(0)

  const activeCelId =
    Object.values(project.cels).find((c) => c.layerId === activeLayerId)?.id ?? null

  const fitView = (): void => {
    setViewZoom(1)
    setViewPanX(0)
    setViewPanY(0)
    setViewRotationDeg(0)
  }

  const isEraser = activeTool === 'eraser'
  const currentSize = isEraser ? eraserSize : brushSize
  const currentOpacity = isEraser ? eraserOpacity : brushOpacity

  useEffect(() => {
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge?.onMenuAction) return
    return bridge.onMenuAction((action) => {
      switch (action) {
        case 'file:new':
          setNewProjectOpen(true)
          break
        case 'file:open':
          onOpenProject()
          break
        case 'file:save':
          onSave(false)
          break
        case 'file:save-as':
          onSave(true)
          break
        case 'file:autosave-toggle':
          onToggleAutoSave()
          break
        case 'file:import':
          onImportMedia()
          break
        case 'file:export':
          setExportOpen(true)
          break
        case 'file:settings':
          setSettingsOpen(true)
          break
        case 'file:home':
          onGoHome()
          break
        case 'edit:select-all': {
          const active = document.activeElement as HTMLElement | null
          if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) {
            break
          }
          if (activeTool === 'node') {
            const targetPathIds =
              selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
            const allNodes = targetPathIds.flatMap(
              (pid) => project.paths[pid]?.subpaths.flatMap((sp) => sp.nodes.map((n) => n.id)) ?? []
            )
            if (allNodes.length > 0) {
              setSelectedNodeIds(allNodes)
              setSelectedNodeId(allNodes[0] ?? null)
            }
          } else if (activeCelId) {
            const cel = project.cels[activeCelId]
            const allPaths = (cel?.actionIds ?? []).filter(
              (id) => Boolean(project.paths[id]) && !project.paths[id]?.hidden && !project.paths[id]?.locked
            )
            setSelectedPathIds(allPaths)
            setSelectedPathId(allPaths[0] ?? null)
          }
          break
        }
      }
    })
  }, [onOpenProject, onSave, onToggleAutoSave, onImportMedia, onGoHome, activeTool, activeCelId, selectedPathId, selectedPathIds, project.cels, project.paths])

  const toggleRightPanel = (panel: 'layers' | 'color' | 'brushes' | 'ai'): void => {
    setManchMode(false)
    setRightPanelMode((prev) => (prev === panel ? null : panel))
  }

  useEffect(() => {
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    void bridge?.getSettings?.().then((s) => {
      if (s?.customShortcuts) {
        setShortcutMap({ ...DEFAULT_SHORTCUT_MAP, ...s.customShortcuts })
      }
    })
  }, [settingsOpen])

  useEffect(() => {
    if (!contextMenu) return
    const handleOutside = (e: PointerEvent): void => {
      const target = e.target as HTMLElement | null
      if (target?.closest('[data-testid="canvas-context-menu"]')) return
      setContextMenu(null)
    }
    window.addEventListener('pointerdown', handleOutside, true)
    return () => window.removeEventListener('pointerdown', handleOutside, true)
  }, [contextMenu])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return
      }
      const sc = (id: string): boolean => matchesShortcutEvent(e, shortcutMap[id] ?? DEFAULT_SHORTCUT_MAP[id] ?? '')

      if (sc('file.new')) {
        e.preventDefault()
        setNewProjectOpen(true)
      } else if (sc('file.saveAs')) {
        e.preventDefault()
        onSave(true)
      } else if (sc('file.save')) {
        e.preventDefault()
        onSave(false)
      } else if (sc('file.open')) {
        e.preventDefault()
        onOpenProject()
      } else if (sc('file.export')) {
        e.preventDefault()
        setExportOpen(true)
      } else if (sc('edit.redo') || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y')) {
        e.preventDefault()
        onRedo()
      } else if (sc('edit.undo')) {
        e.preventDefault()
        onUndo()
      } else if (sc('view.zoomIn')) {
        e.preventDefault()
        setViewZoom((z) => Math.min(8, Number((z * 1.25).toFixed(2))))
      } else if (sc('view.zoomOut')) {
        e.preventDefault()
        setViewZoom((z) => Math.max(0.125, Number((z / 1.25).toFixed(2))))
      } else if (sc('view.fit')) {
        e.preventDefault()
        fitView()
      } else if (sc('object.front')) {
        const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
        if (ids.length > 0 && activeCelId) {
          e.preventDefault()
          onCommand({ type: 'path.reorder', payload: { celId: activeCelId, actionIds: ids, position: 'front' } })
        }
      } else if (sc('object.back')) {
        const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
        if (ids.length > 0 && activeCelId) {
          e.preventDefault()
          onCommand({ type: 'path.reorder', payload: { celId: activeCelId, actionIds: ids, position: 'back' } })
        }
      } else if (sc('object.forward')) {
        const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
        if (ids.length > 0 && activeCelId) {
          e.preventDefault()
          onCommand({ type: 'path.reorder', payload: { celId: activeCelId, actionIds: ids, position: 'forward' } })
        }
      } else if (sc('object.backward')) {
        const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
        if (ids.length > 0 && activeCelId) {
          e.preventDefault()
          onCommand({ type: 'path.reorder', payload: { celId: activeCelId, actionIds: ids, position: 'backward' } })
        }
      } else if (sc('timeline.playPause')) {
        if (activeTool !== 'pen') {
          e.preventDefault()
          onTogglePlay()
        }
      } else if (sc('timeline.prevFrame')) {
        onSelectFrame(Math.max(1, currentFrame - 1))
      } else if (sc('timeline.nextFrame')) {
        onSelectFrame(Math.min(project.durationFrames, currentFrame + 1))
      } else if (sc('tool.arrow')) {
        setActiveTool('arrow')
      } else if (sc('tool.node')) {
        setActiveTool('node')
      } else if (sc('tool.pen')) {
        setActiveTool('pen')
      } else if (sc('tool.shapeBuilder')) {
        setActiveTool('shapeBuilder')
      } else if (sc('tool.livePaint')) {
        setActiveTool('livePaint')
      } else if (sc('tool.text')) {
        setActiveTool('text')
      } else if (sc('tool.rect')) {
        setActiveTool('rect')
      } else if (sc('tool.ellipse')) {
        setActiveTool('ellipse')
      } else if (sc('tool.polygon')) {
        setActiveTool('polygon')
      } else if (sc('tool.brush')) {
        setActiveTool('brush')
      } else if (sc('tool.eraser')) {
        setActiveTool('eraser')
      } else if (sc('tool.smudge')) {
        setActiveTool('smudge')
      } else if (sc('tool.fill')) {
        setActiveTool('fill')
      } else if (sc('tool.selection')) {
        setActiveTool('selection')
      } else if (sc('tool.eyedropper')) {
        setActiveTool('eyedropper')
      } else if (e.key === '0' && !e.ctrlKey && !e.metaKey) {
        fitView()
      } else if (sc('edit.deselect')) {
        setContextMenu(null)
        if (activeTool === 'arrow') {
          setSelectedPathIds([])
          setSelectedPathId(null)
        } else if (activeTool === 'node') {
          setSelectedNodeIds([])
          setSelectedNodeId(null)
          setSelectedSegment(null)
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        if (activeTool === 'node') {
          const targetPathIds =
            selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
          const allNodes = targetPathIds.flatMap(
            (pid) => project.paths[pid]?.subpaths.flatMap((sp) => sp.nodes.map((n) => n.id)) ?? []
          )
          if (allNodes.length > 0) {
            setSelectedNodeIds(allNodes)
            setSelectedNodeId(allNodes[0] ?? null)
          }
        } else if (activeCelId) {
          const cel = project.cels[activeCelId]
          const allPaths = (cel?.actionIds ?? []).filter(
            (id) => Boolean(project.paths[id]) && !project.paths[id]?.hidden && !project.paths[id]?.locked
          )
          setSelectedPathIds(allPaths)
          setSelectedPathId(allPaths[0] ?? null)
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
        if (ids.length > 0 && activeCelId) {
          e.preventDefault()
          onCommand({ type: 'path.duplicate', payload: { celId: activeCelId, actionIds: ids, dx: 20, dy: 20 } })
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
        const copied = ids.map((id) => project.paths[id]).filter((p): p is PathData => Boolean(p))
        if (copied.length > 0) {
          e.preventDefault()
          setClipboardPaths(copied)
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
        const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
        const copied = ids.map((id) => project.paths[id]).filter((p): p is PathData => Boolean(p))
        if (copied.length > 0 && activeCelId) {
          e.preventDefault()
          setClipboardPaths(copied)
          onCommand({ type: 'path.deleteMany', payload: { celId: activeCelId, actionIds: ids } })
          setSelectedPathIds([])
          setSelectedPathId(null)
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (clipboardPaths.length > 0 && activeCelId) {
          e.preventDefault()
          onCommand({ type: 'path.paste', payload: { celId: activeCelId, paths: clipboardPaths, dx: 20, dy: 20 } })
        }
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'g') {
        const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
        if (ids.length > 0) {
          e.preventDefault()
          onCommand({ type: 'path.ungroup', payload: { actionIds: ids } })
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
        if (ids.length >= 2) {
          e.preventDefault()
          onCommand({ type: 'path.group', payload: { actionIds: ids } })
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const step = e.shiftKey ? 10 : 1
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        if (activeTool === 'arrow') {
          const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
          if (ids.length > 0) {
            e.preventDefault()
            onCommand({ type: 'path.transform', payload: { actionIds: ids, dx, dy } })
          }
        } else if (activeTool === 'node' && selectedPathId) {
          const nids = selectedNodeIds.length > 0 ? selectedNodeIds : selectedNodeId ? [selectedNodeId] : []
          if (nids.length > 0) {
            e.preventDefault()
            onCommand({ type: 'path.nodesMove', payload: { actionId: selectedPathId, nodeIds: nids, dx, dy } })
          }
        }
      } else if (e.key === 'Delete' || (e.key === 'Backspace' && activeTool !== 'pen')) {
        const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
        if (activeTool === 'arrow' && ids.length > 0 && activeCelId) {
          e.preventDefault()
          onCommand({ type: 'path.deleteMany', payload: { celId: activeCelId, actionIds: ids } })
          setSelectedPathIds([])
          setSelectedPathId(null)
          setSelectedNodeId(null)
          setSelectedNodeIds([])
          setSelectedSegment(null)
        } else if (activeTool === 'node' && selectedNodeId && selectedPathId && activeCelId) {
          e.preventDefault()
          const nids = selectedNodeIds.length > 0 ? selectedNodeIds : [selectedNodeId]
          for (const nid of nids) {
            onCommand({
              type: 'path.nodeDelete',
              payload: { celId: activeCelId, actionId: selectedPathId, nodeId: nid }
            })
          }
          setSelectedNodeId(null)
          setSelectedNodeIds([])
        } else if (activeTool === 'node' && selectedSegment && activeCelId) {
          e.preventDefault()
          onCommand({
            type: 'path.segmentDelete',
            payload: {
              celId: activeCelId,
              actionId: selectedSegment.actionId,
              subpathIndex: selectedSegment.subpathIndex,
              segmentIndex: selectedSegment.segmentIndex
            }
          })
          setSelectedSegment(null)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    activeCelId,
    activeTool,
    clipboardPaths,
    onCommand,
    onUndo,
    onRedo,
    onSave,
    onOpenProject,
    onTogglePlay,
    project.cels,
    project.paths,
    selectedNodeId,
    selectedNodeIds,
    selectedPathId,
    selectedPathIds,
    selectedSegment
  ])

  return (
    <div className="rm-studio" data-testid="studio-shell">
      <header className="rm-topbar" data-testid="studio-topbar">
        <div className="rm-topbar-group">
          <span className="rm-brand">Rangmanch{isDirty ? ' *' : ''}</span>
          <ToolButton label="Home" data-testid="home-btn" icon={<Home size={20} />} onClick={onGoHome} />
          <ToolButton
            label="Undo"
            shortcut="Ctrl+Z"
            data-testid="undo-btn"
            disabled={!canUndo}
            icon={<Undo2 size={20} />}
            onClick={onUndo}
          />
          <ToolButton
            label="Redo"
            shortcut="Ctrl+Y"
            data-testid="redo-btn"
            disabled={!canRedo}
            icon={<Redo2 size={20} />}
            onClick={onRedo}
          />
        </div>

        <div className="rm-topbar-group">
          <ToolButton
            label="Zoom out"
            data-testid="zoom-out-btn"
            icon={<ZoomOut size={20} />}
            onClick={() => setViewZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
          />
          <span className="rm-empty-hint rm-tabular" data-testid="zoom-readout">
            {Math.round(viewZoom * 100)}%
          </span>
          <ToolButton
            label="Zoom in"
            data-testid="zoom-in-btn"
            icon={<ZoomIn size={20} />}
            onClick={() => setViewZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
          />
          <ToolButton
            label="Rotate view"
            data-testid="rotate-view-btn"
            icon={<RotateCw size={20} />}
            onClick={() => setViewRotationDeg((r) => (r + 15) % 360)}
          />
          <ToolButton
            label="Fit view"
            shortcut="0"
            data-testid="fit-view-btn"
            icon={<Maximize2 size={20} />}
            onClick={fitView}
          />
        </div>

        <div className="rm-topbar-group">
          <Button
            variant={manchMode ? 'primary' : 'secondary'}
            data-testid="manch-mode-btn"
            onClick={() => setManchMode((m) => !m)}
          >
            <Bone size={20} />
            {manchMode ? 'Done' : 'Manch'}
          </Button>
          <ToolButton
            label="Toggle timeline"
            icon={<PanelBottomClose size={20} />}
            active={timelineOpen}
            onClick={() => setTimelineOpen((v) => !v)}
          />
        </div>
      </header>

      <div className="rm-workspace-row">
        <aside className="rm-tool-rail" data-testid="studio-tool-rail" aria-label="Drawing tools">
          <div className="rm-tool-rail-stack">
            <ToolButton
              label="Arrow (Select)"
              shortcut="V"
              data-testid="tool-arrow"
              active={activeTool === 'arrow'}
              icon={<MousePointer size={20} />}
              onClick={() => setActiveTool('arrow')}
            />
            <ToolButton
              label="Node tool"
              shortcut="A"
              data-testid="tool-node"
              active={activeTool === 'node'}
              icon={<MousePointer2 size={20} />}
              onClick={() => setActiveTool('node')}
            />
            <ToolButton
              label="Pen"
              shortcut="P"
              data-testid="tool-pen"
              active={activeTool === 'pen'}
              icon={<PenTool size={20} />}
              onClick={() => setActiveTool('pen')}
            />
            <ToolButton
              label="Rectangle"
              shortcut="R"
              data-testid="tool-rect"
              active={activeTool === 'rect'}
              icon={<Square size={20} />}
              onClick={() => setActiveTool('rect')}
            />
            <ToolButton
              label="Ellipse"
              shortcut="O"
              data-testid="tool-ellipse"
              active={activeTool === 'ellipse'}
              icon={<Circle size={20} />}
              onClick={() => setActiveTool('ellipse')}
            />
            <ToolButton
              label="Polygon"
              shortcut="Y"
              data-testid="tool-polygon"
              active={activeTool === 'polygon'}
              icon={<Hexagon size={20} />}
              onClick={() => setActiveTool('polygon')}
            />
            <ToolButton
              label="Shape builder"
              shortcut="Shift+M"
              data-testid="tool-shape-builder"
              active={activeTool === 'shapeBuilder'}
              icon={<Combine size={20} />}
              onClick={() => setActiveTool('shapeBuilder')}
            />
            <ToolButton
              label="Live paint bucket"
              shortcut="K"
              data-testid="tool-live-paint"
              active={activeTool === 'livePaint'}
              icon={<PaintRoller size={20} />}
              onClick={() => setActiveTool('livePaint')}
            />
            <ToolButton
              label="Text"
              shortcut="T"
              data-testid="tool-text"
              active={activeTool === 'text'}
              icon={<Type size={20} />}
              onClick={() => setActiveTool('text')}
            />
            <ToolButton
              label="Brush"
              shortcut="B"
              data-testid="tool-brush"
              active={activeTool === 'brush'}
              icon={<Brush size={20} />}
              onClick={() => {
                if (activeTool === 'brush') {
                  toggleRightPanel('brushes')
                } else {
                  setActiveTool('brush')
                }
              }}
            />
            <ToolButton
              label="Eraser"
              shortcut="E"
              data-testid="tool-eraser"
              active={activeTool === 'eraser'}
              icon={<Eraser size={20} />}
              onClick={() => setActiveTool('eraser')}
            />
            <ToolButton
              label="Smudge"
              shortcut="S"
              active={activeTool === 'smudge'}
              icon={<Droplet size={20} />}
              onClick={() => setActiveTool('smudge')}
            />
            <ToolButton
              label="Fill"
              shortcut="G"
              data-testid="tool-fill"
              active={activeTool === 'fill'}
              icon={<PaintBucket size={20} />}
              onClick={() => setActiveTool('fill')}
            />
            <ToolButton
              label="Selection"
              shortcut="L"
              data-testid="tool-selection"
              active={activeTool === 'selection'}
              icon={<Lasso size={20} />}
              onClick={() => setActiveTool('selection')}
            />
          </div>

          <button
            type="button"
            className="rm-color-swatch-btn"
            data-testid="color-swatch-btn"
            aria-label="Color picker"
            title="Color picker"
            style={{ backgroundColor: brushColor }}
            onClick={() => {
              setPreviousColor(brushColor)
              toggleRightPanel('color')
            }}
          />
        </aside>

        <main className="rm-center-col">
          <div className="rm-brush-strip">
            <SliderWithInput
              label="Size"
              value={currentSize}
              min={1}
              max={1000}
              unit="px"
              onChange={(v) => (isEraser ? onChangeEraserSize(v) : onChangeBrushSize(v))}
            />
            <SliderWithInput
              label="Opacity"
              value={currentOpacity}
              min={1}
              max={100}
              unit="%"
              onChange={(v) => (isEraser ? onChangeEraserOpacity(v) : onChangeBrushOpacity(v))}
            />
            {isEraser ? (
              <div className="rm-topbar-group" role="group" aria-label="Eraser mode">
                <Button
                  variant={eraserMode === 'partial' ? 'primary' : 'secondary'}
                  data-testid="eraser-partial-btn"
                  onClick={() => onChangeEraserMode('partial')}
                >
                  Partial
                </Button>
                <Button
                  variant={eraserMode === 'whole' ? 'primary' : 'secondary'}
                  data-testid="eraser-whole-btn"
                  onClick={() => onChangeEraserMode('whole')}
                >
                  Whole stroke
                </Button>
              </div>
            ) : null}
            {activeTool === 'fill' ? (
              <SliderWithInput
                label="Gap close"
                value={fillGapSize}
                min={0}
                max={32}
                unit="px"
                onChange={setFillGapSize}
              />
            ) : null}
            {activeTool === 'arrow' ? (
              <label
                className="rm-topbar-group"
                style={{ gap: '6px', cursor: 'pointer', fontSize: '12px', padding: '0 6px' }}
              >
                <input
                  type="checkbox"
                  data-testid="scale-stroke-width-toggle"
                  checked={scaleStrokeWidth}
                  onChange={(e) => setScaleStrokeWidth(e.target.checked)}
                />
                Scale stroke width
              </label>
            ) : null}
            {activeTool === 'node' ? (
              <div className="rm-topbar-group" role="group" aria-label="Node controls" data-testid="node-controls">
                {(() => {
                  const selPath = selectedPathId ? project.paths[selectedPathId] : undefined
                  const nids = new Set(
                    selectedNodeIds.length > 0 ? selectedNodeIds : selectedNodeId ? [selectedNodeId] : []
                  )
                  const neighborCount = selPath
                    ? selPath.subpaths.reduce((acc, sp) => acc + findNeighboringSegments(sp, nids).length, 0)
                    : 0
                  const canAddNode = Boolean(selectedPathId && neighborCount > 0)
                  return (
                    <Button
                      variant="secondary"
                      data-testid="add-node-btn"
                      disabled={!canAddNode}
                      title={
                        canAddNode
                          ? 'Add node halfway between selected neighboring nodes'
                          : 'Disabled: select 2 or more neighboring nodes on the same path'
                      }
                      onClick={() => {
                        if (selectedPathId) {
                          onCommand({
                            type: 'path.insertBetweenSelected',
                            payload: { actionId: selectedPathId, nodeIds: [...nids] }
                          })
                        }
                      }}
                    >
                      Add node
                    </Button>
                  )
                })()}
                {selectedPathId && selectedNodeId ? (
                  <>
                    <Button
                      variant="secondary"
                      data-testid="node-corner-btn"
                      onClick={() =>
                        onCommand({
                          type: 'path.nodeKind',
                          payload: { actionId: selectedPathId, nodeId: selectedNodeId, kind: 'corner' }
                        })
                      }
                    >
                      Corner
                    </Button>
                    <Button
                      variant="secondary"
                      data-testid="node-smooth-btn"
                      onClick={() =>
                        onCommand({
                          type: 'path.nodeKind',
                          payload: { actionId: selectedPathId, nodeId: selectedNodeId, kind: 'smooth' }
                        })
                      }
                    >
                      Smooth
                    </Button>
                    <Button
                      variant="secondary"
                      data-testid="node-break-btn"
                      onClick={() =>
                        onCommand({
                          type: 'path.break',
                          payload: { actionId: selectedPathId, nodeId: selectedNodeId }
                        })
                      }
                    >
                      Break
                    </Button>
                    {activeCelId ? (
                      <Button
                        variant="secondary"
                        data-testid="node-delete-btn"
                        onClick={() => {
                          onCommand({
                            type: 'path.nodeDelete',
                            payload: { celId: activeCelId, actionId: selectedPathId, nodeId: selectedNodeId }
                          })
                          setSelectedNodeId(null)
                        }}
                      >
                        Delete node
                      </Button>
                    ) : null}
                  </>
                ) : null}
                {selectedSegment && activeCelId ? (
                  <Button
                    variant="secondary"
                    data-testid="segment-delete-btn"
                    onClick={() => {
                      onCommand({
                        type: 'path.segmentDelete',
                        payload: {
                          celId: activeCelId,
                          actionId: selectedSegment.actionId,
                          subpathIndex: selectedSegment.subpathIndex,
                          segmentIndex: selectedSegment.segmentIndex
                        }
                      })
                      setSelectedSegment(null)
                    }}
                  >
                    Delete segment
                  </Button>
                ) : null}
              </div>
            ) : null}
            {activeTool === 'selection' ? (
              <div className="rm-topbar-group" role="group" aria-label="Selection controls">
                <Button
                  variant={selectionMode === 'rectangle' ? 'primary' : 'secondary'}
                  onClick={() => setSelectionMode('rectangle')}
                >
                  Rect
                </Button>
                <Button
                  variant={selectionMode === 'ellipse' ? 'primary' : 'secondary'}
                  onClick={() => setSelectionMode('ellipse')}
                >
                  Ellipse
                </Button>
                <Button
                  variant={selectionMode === 'lasso' ? 'primary' : 'secondary'}
                  onClick={() => setSelectionMode('lasso')}
                >
                  Lasso
                </Button>
                {selectionShape && activeCelId ? (
                  <>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        onCommand({
                          type: 'selection.transform',
                          payload: { celId: activeCelId, shape: selectionShape, flipX: true }
                        })
                      }
                    >
                      Flip H
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        onCommand({
                          type: 'selection.transform',
                          payload: {
                            celId: activeCelId,
                            shape: selectionShape,
                            rotationDeg: 15
                          }
                        })
                      }
                    >
                      Rotate 15°
                    </Button>
                    <ToolButton
                      label="Delete selection"
                      icon={<Trash2 size={18} />}
                      onClick={() => {
                        onCommand({
                          type: 'selection.delete',
                          payload: { celId: activeCelId, shape: selectionShape }
                        })
                        setSelectionShape(null)
                      }}
                    />
                  </>
                ) : null}
              </div>
            ) : null}
            {activeTool === 'arrow' && (selectedPathIds.length > 0 || selectedPathId) ? (
              <div className="rm-topbar-group" role="group" aria-label="Path controls" data-testid="arrow-controls">
                {(() => {
                  const ids = selectedPathIds.length > 0 ? selectedPathIds : selectedPathId ? [selectedPathId] : []
                  return (
                    <>
                      <Button
                        variant="secondary"
                        data-testid="arrow-flip-h-btn"
                        onClick={() =>
                          onCommand({ type: 'path.transform', payload: { actionIds: ids, flipX: true } })
                        }
                      >
                        Flip H
                      </Button>
                      <Button
                        variant="secondary"
                        data-testid="arrow-flip-v-btn"
                        onClick={() =>
                          onCommand({ type: 'path.transform', payload: { actionIds: ids, flipY: true } })
                        }
                      >
                        Flip V
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          onCommand({ type: 'path.transform', payload: { actionIds: ids, rotationDeg: 15 } })
                        }
                      >
                        Rotate 15°
                      </Button>
                      {activeCelId ? (
                        <Button
                          variant="secondary"
                          data-testid="arrow-duplicate-btn"
                          onClick={() =>
                            onCommand({
                              type: 'path.duplicate',
                              payload: { celId: activeCelId, actionIds: ids, dx: 20, dy: 20 }
                            })
                          }
                        >
                          Duplicate
                        </Button>
                      ) : null}
                      {ids.length >= 2 ? (
                        <Button
                          variant="secondary"
                          data-testid="arrow-group-btn"
                          onClick={() => onCommand({ type: 'path.group', payload: { actionIds: ids } })}
                        >
                          Group
                        </Button>
                      ) : null}
                      {ids.some((id) => Boolean(project.paths[id]?.groupId)) ? (
                        <Button
                          variant="secondary"
                          data-testid="arrow-ungroup-btn"
                          onClick={() => onCommand({ type: 'path.ungroup', payload: { actionIds: ids } })}
                        >
                          Ungroup
                        </Button>
                      ) : null}
                      {activeCelId ? (
                        <ToolButton
                          label="Delete path"
                          data-testid="arrow-delete-btn"
                          icon={<Trash2 size={18} />}
                          onClick={() => {
                            onCommand({ type: 'path.deleteMany', payload: { celId: activeCelId, actionIds: ids } })
                            setSelectedPathIds([])
                            setSelectedPathId(null)
                          }}
                        />
                      ) : null}
                    </>
                  )
                })()}
              </div>
            ) : null}
          </div>

          <div
            className="rm-canvas-stage-area"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const file = e.dataTransfer.files[0] as (File & { path?: string }) | undefined
              if (file?.path) {
                onDropMediaPath(file.path)
              }
            }}
          >
            <StudioCanvas
              project={project}
              assetDataUrls={assetDataUrls}
              activeLayerId={activeLayerId}
              currentFrame={currentFrame}
              onionSkin={onionSkin}
              activeTool={activeTool}
              activeBrushId={activeBrushId}
              selectionMode={selectionMode}
              selectionShape={selectionShape}
              eraserMode={eraserMode}
              brushColor={brushColor}
              toolSize={currentSize}
              toolOpacity={currentOpacity}
              fillGapSize={fillGapSize}
              scaleStrokeWidth={scaleStrokeWidth}
              viewZoom={viewZoom}
              viewPanX={viewPanX}
              viewPanY={viewPanY}
              viewRotationDeg={viewRotationDeg}
              aiDrawingStroke={aiDrawingStroke}
              aiIsDrawing={aiIsDrawing}
              manchMode={manchMode}
              selectedBoneId={selectedBoneId}
              selectedPathId={selectedPathId}
              selectedPathIds={selectedPathIds}
              selectedNodeId={selectedNodeId}
              selectedNodeIds={selectedNodeIds}
              selectedSegment={selectedSegment}
              selectedTextId={selectedTextId}
              onSelectBone={setSelectedBoneId}
              onSelectPath={setSelectedPathId}
              onSelectPaths={setSelectedPathIds}
              onSelectNode={setSelectedNodeId}
              onSelectNodes={setSelectedNodeIds}
              onSelectSegment={setSelectedSegment}
              onSelectText={setSelectedTextId}
              onPanChange={(dx, dy) => {
                setViewPanX((x) => x + dx)
                setViewPanY((y) => y + dy)
              }}
              onOpenContextMenu={(m) => setContextMenu(m)}
              onCommand={onCommand}
              onChangeSelectionShape={setSelectionShape}
              onCommitStroke={(celId, points) => {
                if (points.length >= 2) {
                  const pathData = fitPathFromPoints(
                    points,
                    {
                      brushId: activeBrushId,
                      color: brushColor,
                      size: brushSize,
                      opacity: brushOpacity / 100,
                      seed: Math.floor(Math.random() * 100000),
                      ends: 'round'
                    },
                    () => globalThis.crypto.randomUUID()
                  )
                  const actionId = globalThis.crypto.randomUUID()
                  const res = onCommand({
                    type: 'path.add',
                    payload: { actionId, celId, path: pathData }
                  })
                  if (res.ok) setSelectedPathId(actionId)
                  return res
                }
                return onCommitStroke(celId, brushSize, brushOpacity, points)
              }}
              onCommitErase={(celId, points) =>
                onCommitErase(celId, eraserSize, eraserOpacity, points)
              }
              onCommitSmudge={(celId, points) =>
                onCommand({
                  type: 'stroke.smudge',
                  payload: {
                    celId,
                    brushId: 'watercolor-smudge',
                    size: brushSize,
                    opacity: brushOpacity / 100,
                    points
                  }
                })
              }
              onRemoveStroke={onRemoveStroke}
              onCommitFill={(celId, x, y, needsConfirm) => {
                if (needsConfirm) {
                  setPendingOpenFill({ celId, x, y })
                } else {
                  onCommand({
                    type: 'fill.add',
                    payload: {
                      celId,
                      color: brushColor,
                      opacity: brushOpacity / 100,
                      x,
                      y,
                      tolerance: 32,
                      gapSize: fillGapSize
                    }
                  })
                }
              }}
              onPickColor={(hex) => {
                onChangeColor(hex)
                setActiveTool('brush')
              }}
              onDrawBlocked={(msg) => setStatusMessage(msg)}
            />
          </div>
        </main>

        <Dialog
          open={Boolean(pendingOpenFill)}
          title="Fill open area?"
          onClose={() => setPendingOpenFill(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setPendingOpenFill(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  if (pendingOpenFill) {
                    onCommand({
                      type: 'fill.add',
                      payload: {
                        celId: pendingOpenFill.celId,
                        color: brushColor,
                        opacity: brushOpacity / 100,
                        x: pendingOpenFill.x,
                        y: pendingOpenFill.y,
                        tolerance: 32,
                        gapSize: fillGapSize
                      }
                    })
                  }
                  setPendingOpenFill(null)
                }}
              >
                Fill canvas
              </Button>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            This area is not enclosed and will fill to the canvas edge. Continue?
          </p>
        </Dialog>

        {manchMode || rightPanelMode !== null ? (
          <aside className="rm-right-col" data-testid="studio-right-col">
            {selectedTextId && project.texts[selectedTextId] ? (
              <Panel title="Text">
                {(() => {
                  const selText = project.texts[selectedTextId]!
                  return (
                    <div className="rm-new-form" data-testid="text-panel">
                      <Input
                        label="Content"
                        value={selText.content}
                        onChange={(e) => {
                          const val = e.target.value
                          if (val.length > 0) {
                            onCommand({
                              type: 'text.update',
                              payload: {
                                actionId: selectedTextId,
                                text: { ...selText, content: val }
                              }
                            })
                          }
                        }}
                      />
                      <div className="rm-field">
                        <span className="rm-field-label">Font</span>
                        <select
                          className="rm-select"
                          value={selText.fontId}
                          onChange={(e) =>
                            onCommand({
                              type: 'text.update',
                              payload: {
                                actionId: selectedTextId,
                                text: { ...selText, fontId: e.target.value }
                              }
                            })
                          }
                        >
                          <option value="Mukta">Mukta (Devanagari + Latin)</option>
                          <option value="Inter">Inter</option>
                          <option value="serif">Serif</option>
                          <option value="monospace">Monospace</option>
                        </select>
                      </div>
                      <SliderWithInput
                        label="Font size"
                        value={Math.round(selText.size)}
                        min={8}
                        max={400}
                        unit="px"
                        onChange={(v) =>
                          onCommand({
                            type: 'text.update',
                            payload: {
                              actionId: selectedTextId,
                              text: { ...selText, size: v }
                            }
                          })
                        }
                      />
                      <SliderWithInput
                        label="Letter spacing"
                        value={Math.round(selText.spacing)}
                        min={-10}
                        max={40}
                        unit="px"
                        onChange={(v) =>
                          onCommand({
                            type: 'text.update',
                            payload: {
                              actionId: selectedTextId,
                              text: { ...selText, spacing: v }
                            }
                          })
                        }
                      />
                      <div className="rm-chip-row">
                        {(['left', 'center', 'right'] as const).map((al) => (
                          <Button
                            key={al}
                            variant={selText.align === al ? 'primary' : 'secondary'}
                            onClick={() =>
                              onCommand({
                                type: 'text.update',
                                payload: {
                                  actionId: selectedTextId,
                                  text: { ...selText, align: al }
                                }
                              })
                            }
                          >
                            {al[0]!.toUpperCase() + al.slice(1)}
                          </Button>
                        ))}
                      </div>
                      <div className="rm-chip-row">
                        {activeCelId ? (
                          <Button
                            variant="primary"
                            data-testid="convert-text-paths-btn"
                            onClick={() => {
                              onCommand({
                                type: 'text.toPaths',
                                payload: { celId: activeCelId, actionId: selectedTextId }
                              })
                              setSelectedPathId(selectedTextId)
                              setSelectedTextId(null)
                            }}
                          >
                            Convert to paths
                          </Button>
                        ) : null}
                        {activeCelId ? (
                          <Button
                            variant="secondary"
                            onClick={() => {
                              onCommand({
                                type: 'text.delete',
                                payload: { celId: activeCelId, actionId: selectedTextId }
                              })
                              setSelectedTextId(null)
                            }}
                          >
                            Delete
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  )
                })()}
              </Panel>
            ) : null}
            {selectedPathId && project.paths[selectedPathId] ? (
              <Panel title="Path appearance">
                {(() => {
                  const selPath = project.paths[selectedPathId]!
                  const st = selPath.stroke
                  return (
                    <div className="rm-new-form" data-testid="path-appearance-panel">
                      <div className="rm-field">
                        <span className="rm-field-label">Brush style</span>
                        <select
                          className="rm-select"
                          value={st?.brushId ?? activeBrushId}
                          onChange={(e) =>
                            onCommand({
                              type: 'path.appearance',
                              payload: { actionId: selectedPathId, brushId: e.target.value }
                            })
                          }
                        >
                          {BUILTIN_BRUSHES.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <SliderWithInput
                        label="Path width"
                        value={Math.round(st?.size ?? 4)}
                        min={1}
                        max={200}
                        unit="px"
                        onChange={(v) =>
                          onCommand({
                            type: 'path.appearance',
                            payload: { actionId: selectedPathId, size: v }
                          })
                        }
                      />
                      <SliderWithInput
                        label="Path opacity"
                        value={Math.round((st?.opacity ?? 1) * 100)}
                        min={1}
                        max={100}
                        unit="%"
                        onChange={(v) =>
                          onCommand({
                            type: 'path.appearance',
                            payload: { actionId: selectedPathId, opacity: v / 100 }
                          })
                        }
                      />
                      <div className="rm-chip-row">
                        <Button
                          variant={st?.ends === 'round' ? 'primary' : 'secondary'}
                          onClick={() =>
                            onCommand({
                              type: 'path.appearance',
                              payload: { actionId: selectedPathId, ends: 'round' }
                            })
                          }
                        >
                          Round
                        </Button>
                        <Button
                          variant={st?.ends === 'tapered' ? 'primary' : 'secondary'}
                          onClick={() =>
                            onCommand({
                              type: 'path.appearance',
                              payload: { actionId: selectedPathId, ends: 'tapered' }
                            })
                          }
                        >
                          Tapered
                        </Button>
                        <Button
                          variant={st?.ends === 'butt' ? 'primary' : 'secondary'}
                          onClick={() =>
                            onCommand({
                              type: 'path.appearance',
                              payload: { actionId: selectedPathId, ends: 'butt' }
                            })
                          }
                        >
                          Butt
                        </Button>
                      </div>
                      <div className="rm-chip-row">
                        <Button
                          variant={selPath.fill ? 'primary' : 'secondary'}
                          onClick={() =>
                            onCommand({
                              type: 'path.appearance',
                              payload: {
                                actionId: selectedPathId,
                                fill: selPath.fill ? null : brushColor
                              }
                            })
                          }
                        >
                          {selPath.fill ? 'Clear fill' : 'Fill color'}
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            onCommand({
                              type: 'path.appearance',
                              payload: {
                                actionId: selectedPathId,
                                widthProfile: [
                                  { t: 0, factor: 0.2 },
                                  { t: 0.5, factor: 1.5 },
                                  { t: 1, factor: 0.2 }
                                ]
                              }
                            })
                          }
                        >
                          Bulge profile
                        </Button>
                      </div>
                      {activeCelId
                        ? (() => {
                            const cel = project.cels[activeCelId]
                            const otherPathId = cel?.actionIds.find(
                              (aid) => aid !== selectedPathId && Boolean(project.paths[aid])
                            )
                            if (!otherPathId) return null
                            return (
                              <div className="rm-field" data-testid="pathfinder-panel">
                                <span className="rm-field-label">Pathfinder</span>
                                <div className="rm-chip-row">
                                  {(['unite', 'subtract', 'intersect', 'exclude', 'divide'] as const).map(
                                    (op) => (
                                      <Button
                                        key={op}
                                        variant="secondary"
                                        onClick={() => {
                                          onCommand({
                                            type: 'path.pathfinder',
                                            payload: {
                                              celId: activeCelId,
                                              actionIdA: selectedPathId,
                                              actionIdB: otherPathId,
                                              op
                                            }
                                          })
                                          setSelectedPathId(null)
                                        }}
                                      >
                                        {op[0]!.toUpperCase() + op.slice(1)}
                                      </Button>
                                    )
                                  )}
                                </div>
                              </div>
                            )
                          })()
                        : null}
                    </div>
                  )
                })()}
              </Panel>
            ) : null}
            {manchMode ? (
              <Panel
                title="Manch (Rig)"
                actions={
                  <Button
                    variant="primary"
                    onClick={() => setManchMode(false)}
                  >
                    Done
                  </Button>
                }
              >
                <div className="rm-new-form" data-testid="manch-panel">
                  <div className="rm-chip-row">
                    <Button
                      variant="primary"
                      data-testid="add-bone-btn"
                      onClick={() => {
                        const bid = globalThis.crypto.randomUUID()
                        const activeLayer = project.layers[activeLayerId]
                        const rig = activeLayer?.rigId ? project.rigs[activeLayer.rigId] : undefined
                        const boneCount = (rig?.bones.length ?? 0) + 1
                        onCommand({
                          type: 'rig.addBone',
                          payload: {
                            layerId: activeLayerId,
                            boneId: bid,
                            parentId: selectedBoneId,
                            name: `Bone ${boneCount}`,
                            x: project.width / 2,
                            y: project.height / 2,
                            length: 120,
                            angle: 0
                          }
                        })
                        setSelectedBoneId(bid)
                      }}
                    >
                      Add bone
                    </Button>
                    <Button
                      variant="secondary"
                      data-testid="auto-weights-btn"
                      onClick={() =>
                        onCommand({
                          type: 'rig.autoWeights',
                          payload: { layerId: activeLayerId }
                        })
                      }
                    >
                      Auto weights
                    </Button>
                  </div>

                  {selectedBoneId ? (
                    <div className="rm-chip-row">
                      <Button
                        variant="secondary"
                        onClick={() =>
                          onCommand({
                            type: 'rig.pose',
                            payload: {
                              layerId: activeLayerId,
                              boneId: selectedBoneId,
                              angle: -30,
                              frame: currentFrame
                            }
                          })
                        }
                      >
                        Pose -30°
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          onCommand({
                            type: 'rig.deleteBone',
                            payload: { layerId: activeLayerId, boneId: selectedBoneId }
                          })
                          setSelectedBoneId(null)
                        }}
                      >
                        Delete bone
                      </Button>
                    </div>
                  ) : null}

                  <div className="rm-field">
                    <span className="rm-field-label">Bone tree</span>
                    {(() => {
                      const activeLayer = project.layers[activeLayerId]
                      const rig = activeLayer?.rigId ? project.rigs[activeLayer.rigId] : undefined
                      if (!rig || rig.bones.length === 0) {
                        return <span className="rm-empty-hint">No bones yet — click Add bone</span>
                      }
                      return rig.bones.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          className="rm-layer-row"
                          data-active={b.id === selectedBoneId ? 'true' : 'false'}
                          onClick={() => setSelectedBoneId(b.id)}
                        >
                          <Bone size={14} style={{ color: 'var(--rm-secondary)' }} />
                          <span className="rm-layer-name">{b.name}</span>
                        </button>
                      ))
                    })()}
                  </div>
                </div>
              </Panel>
            ) : rightPanelMode === 'color' ? (
              <ColorPickerPanel
                color={brushColor}
                previousColor={previousColor}
                recentColors={recentColors}
                savedSwatches={savedSwatches}
                eyedropperActive={activeTool === 'eyedropper'}
                onChangeColor={onChangeColor}
                onSaveSwatch={onSaveSwatch}
                onActivateEyedropper={() => setActiveTool('eyedropper')}
              />
            ) : rightPanelMode === 'brushes' ? (
              <BrushLibraryPanel
                activeBrushId={activeBrushId}
                onSelectBrush={(id) => {
                  onSelectBrush(id)
                  if (selectedPathId && project.paths[selectedPathId]) {
                    onCommand({
                      type: 'path.appearance',
                      payload: { actionId: selectedPathId, brushId: id }
                    })
                  }
                  setRightPanelMode('layers')
                }}
              />
            ) : rightPanelMode === 'ai' ? (
              <AIActivityPanel
                connected={aiConnected}
                paused={aiPaused}
                logs={aiLogs}
                onTogglePause={() => onToggleAiPause?.()}
                onStopAi={() => onStopAi?.()}
                onUndoAi={onUndo}
                onDisconnect={() => onDisconnectAi?.()}
              />
            ) : (
              <LayersPanel
                project={project}
                activeLayerId={activeLayerId}
                onSelectLayer={onSelectLayer}
                onCommand={onCommand}
              />
            )}
          </aside>
        ) : null}

        <aside className="rm-right-activity-bar" aria-label="Studio panels">
          <ToolButton
            label="Brushes panel"
            data-testid="right-brushes-btn"
            active={!manchMode && rightPanelMode === 'brushes'}
            icon={<Brush size={20} />}
            onClick={() => toggleRightPanel('brushes')}
          />
          <ToolButton
            label="Layers panel"
            data-testid="right-layers-btn"
            active={!manchMode && rightPanelMode === 'layers'}
            icon={<LayersIcon size={20} />}
            onClick={() => toggleRightPanel('layers')}
          />
          <ToolButton
            label="Color panel"
            data-testid="right-color-btn"
            active={!manchMode && rightPanelMode === 'color'}
            icon={<Palette size={20} />}
            onClick={() => {
              setPreviousColor(brushColor)
              toggleRightPanel('color')
            }}
          />
          <ToolButton
            label="AI Activity panel"
            data-testid="ai-status-btn"
            active={!manchMode && rightPanelMode === 'ai'}
            icon={<Bot size={20} />}
            onClick={() => toggleRightPanel('ai')}
          />
        </aside>
      </div>

      {timelineOpen ? (
        <section className="rm-timeline-dock" data-testid="studio-timeline">
          <TimelinePanel
            project={project}
            assetDataUrls={assetDataUrls}
            activeLayerId={activeLayerId}
            currentFrame={currentFrame}
            isPlaying={isPlaying}
            loopPlayback={loopPlayback}
            onionSkin={onionSkin}
            onSelectFrame={onSelectFrame}
            onTogglePlay={onTogglePlay}
            onToggleLoop={onToggleLoop}
            onToggleOnionSkin={onToggleOnionSkin}
            onSelectLayer={onSelectLayer}
            onImportMedia={onImportMedia}
            onRecordAudio={onRecordAudio}
            isRecordingAudio={isRecordingAudio}
            onCommand={onCommand}
          />
        </section>
      ) : null}

      <ExportDialog
        open={exportOpen}
        project={project}
        captureCanvasPng={() => {
          const canvas = document.querySelector('[data-testid="studio-canvas"]') as HTMLCanvasElement | null
          return canvas ? canvas.toDataURL('image/png') : ''
        }}
        onClose={() => setExportOpen(false)}
      />
      <SettingsDialog
        open={settingsOpen}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onClose={() => setSettingsOpen(false)}
      />
      <NewProjectDialog open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />

      {contextMenu ? (
        <div
          className="rm-menu-dropdown"
          data-testid="canvas-context-menu"
          style={{
            position: 'fixed',
            left: Math.min(contextMenu.clientX, window.innerWidth - 230),
            top: Math.min(contextMenu.clientY, window.innerHeight - 360),
            zIndex: 500
          }}
        >
          {(() => {
            const ids =
              contextMenu.targetIds && contextMenu.targetIds.length > 0
                ? contextMenu.targetIds
                : selectedPathIds.length > 0
                  ? selectedPathIds
                  : selectedPathId
                    ? [selectedPathId]
                    : []
            const nids = selectedNodeIds.length > 0 ? selectedNodeIds : selectedNodeId ? [selectedNodeId] : []
            const close = (): void => setContextMenu(null)

            if (contextMenu.kind === 'node' && selectedPathId) {
              const selPath = project.paths[selectedPathId]
              const nSet = new Set(nids)
              const canAdd = Boolean(selPath?.subpaths.some((sp) => findNeighboringSegments(sp, nSet).length > 0))
              return (
                <>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!canAdd}
                    onClick={() => {
                      onCommand({ type: 'path.insertBetweenSelected', payload: { actionId: selectedPathId, nodeIds: nids } })
                      close()
                    }}
                  >
                    Add node
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!activeCelId || nids.length === 0}
                    onClick={() => {
                      if (activeCelId) {
                        for (const nid of nids) {
                          onCommand({ type: 'path.nodeDelete', payload: { celId: activeCelId, actionId: selectedPathId, nodeId: nid } })
                        }
                        setSelectedNodeId(null)
                        setSelectedNodeIds([])
                      }
                      close()
                    }}
                  >
                    Delete node
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!selectedNodeId}
                    onClick={() => {
                      if (selectedNodeId) onCommand({ type: 'path.break', payload: { actionId: selectedPathId, nodeId: selectedNodeId } })
                      close()
                    }}
                  >
                    Break
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!selectedNodeId}
                    onClick={() => {
                      if (selectedNodeId) onCommand({ type: 'path.nodeKind', payload: { actionId: selectedPathId, nodeId: selectedNodeId, kind: 'corner' } })
                      close()
                    }}
                  >
                    Corner
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!selectedNodeId}
                    onClick={() => {
                      if (selectedNodeId) onCommand({ type: 'path.nodeKind', payload: { actionId: selectedPathId, nodeId: selectedNodeId, kind: 'smooth' } })
                      close()
                    }}
                  >
                    Smooth
                  </button>
                </>
              )
            }

            if (contextMenu.kind === 'segment' && selectedSegment) {
              return (
                <>
                  <button
                    type="button"
                    className="rm-menu-item"
                    onClick={() => {
                      onCommand({
                        type: 'path.nodeInsert',
                        payload: {
                          actionId: selectedSegment.actionId,
                          subpathIndex: selectedSegment.subpathIndex,
                          segmentIndex: selectedSegment.segmentIndex,
                          t: contextMenu.segmentT ?? 0.5
                        }
                      })
                      close()
                    }}
                  >
                    Add node here
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!activeCelId}
                    onClick={() => {
                      if (activeCelId) {
                        onCommand({
                          type: 'path.segmentDelete',
                          payload: {
                            celId: activeCelId,
                            actionId: selectedSegment.actionId,
                            subpathIndex: selectedSegment.subpathIndex,
                            segmentIndex: selectedSegment.segmentIndex
                          }
                        })
                        setSelectedSegment(null)
                      }
                      close()
                    }}
                  >
                    Delete segment
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    onClick={() => {
                      onCommand({
                        type: 'path.segmentKind',
                        payload: {
                          actionId: selectedSegment.actionId,
                          subpathIndex: selectedSegment.subpathIndex,
                          segmentIndex: selectedSegment.segmentIndex,
                          kind: 'straight'
                        }
                      })
                      close()
                    }}
                  >
                    Make straight
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    onClick={() => {
                      onCommand({
                        type: 'path.segmentKind',
                        payload: {
                          actionId: selectedSegment.actionId,
                          subpathIndex: selectedSegment.subpathIndex,
                          segmentIndex: selectedSegment.segmentIndex,
                          kind: 'curve'
                        }
                      })
                      close()
                    }}
                  >
                    Make curve
                  </button>
                </>
              )
            }

            if (contextMenu.kind === 'object' && ids.length > 0) {
              return (
                <>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!activeCelId}
                    onClick={() => {
                      const copied = ids.map((id) => project.paths[id]).filter((p): p is PathData => Boolean(p))
                      setClipboardPaths(copied)
                      if (activeCelId) onCommand({ type: 'path.deleteMany', payload: { celId: activeCelId, actionIds: ids } })
                      setSelectedPathIds([])
                      setSelectedPathId(null)
                      close()
                    }}
                  >
                    Cut
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    onClick={() => {
                      const copied = ids.map((id) => project.paths[id]).filter((p): p is PathData => Boolean(p))
                      setClipboardPaths(copied)
                      close()
                    }}
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={clipboardPaths.length === 0 || !activeCelId}
                    onClick={() => {
                      if (activeCelId) onCommand({ type: 'path.paste', payload: { celId: activeCelId, paths: clipboardPaths, dx: 20, dy: 20 } })
                      close()
                    }}
                  >
                    Paste
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!activeCelId}
                    onClick={() => {
                      if (activeCelId) onCommand({ type: 'path.duplicate', payload: { celId: activeCelId, actionIds: ids, dx: 20, dy: 20 } })
                      close()
                    }}
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!activeCelId}
                    onClick={() => {
                      if (activeCelId) onCommand({ type: 'path.deleteMany', payload: { celId: activeCelId, actionIds: ids } })
                      setSelectedPathIds([])
                      setSelectedPathId(null)
                      close()
                    }}
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={ids.length < 2}
                    onClick={() => {
                      onCommand({ type: 'path.group', payload: { actionIds: ids } })
                      close()
                    }}
                  >
                    Group
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!ids.some((id) => Boolean(project.paths[id]?.groupId))}
                    onClick={() => {
                      onCommand({ type: 'path.ungroup', payload: { actionIds: ids } })
                      close()
                    }}
                  >
                    Ungroup
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    onClick={() => {
                      onCommand({ type: 'path.transform', payload: { actionIds: ids, flipX: true } })
                      close()
                    }}
                  >
                    Flip horizontal
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    onClick={() => {
                      onCommand({ type: 'path.transform', payload: { actionIds: ids, flipY: true } })
                      close()
                    }}
                  >
                    Flip vertical
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!activeCelId}
                    onClick={() => {
                      if (activeCelId) onCommand({ type: 'path.reorder', payload: { celId: activeCelId, actionIds: ids, position: 'front' } })
                      close()
                    }}
                  >
                    Bring to front
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    disabled={!activeCelId}
                    onClick={() => {
                      if (activeCelId) onCommand({ type: 'path.reorder', payload: { celId: activeCelId, actionIds: ids, position: 'back' } })
                      close()
                    }}
                  >
                    Send to back
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    onClick={() => {
                      const anyLocked = ids.some((id) => project.paths[id]?.locked)
                      onCommand({ type: 'path.setFlags', payload: { actionIds: ids, locked: !anyLocked } })
                      close()
                    }}
                  >
                    Lock / Unlock
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    onClick={() => {
                      onCommand({ type: 'path.resetBoxAngle', payload: { actionIds: ids } })
                      close()
                    }}
                  >
                    Reset box angle
                  </button>
                  <button
                    type="button"
                    className="rm-menu-item"
                    onClick={() => {
                      onCommand({ type: 'path.setFlags', payload: { actionIds: ids, hidden: true } })
                      setSelectedPathIds([])
                      setSelectedPathId(null)
                      close()
                    }}
                  >
                    Hide
                  </button>
                </>
              )
            }

            return (
              <>
                <button
                  type="button"
                  className="rm-menu-item"
                  disabled={clipboardPaths.length === 0 || !activeCelId}
                  onClick={() => {
                    if (activeCelId) onCommand({ type: 'path.paste', payload: { celId: activeCelId, paths: clipboardPaths, dx: 20, dy: 20 } })
                    close()
                  }}
                >
                  Paste
                </button>
                <button
                  type="button"
                  className="rm-menu-item"
                  disabled={!activeCelId}
                  onClick={() => {
                    if (activeCelId) {
                      const cel = project.cels[activeCelId]
                      const allPaths = (cel?.actionIds ?? []).filter(
                        (id) => Boolean(project.paths[id]) && !project.paths[id]?.hidden
                      )
                      setSelectedPathIds(allPaths)
                      setSelectedPathId(allPaths[0] ?? null)
                    }
                    close()
                  }}
                >
                  Select all
                </button>
              </>
            )
          })()}
        </div>
      ) : null}

      <footer className="rm-statusbar" data-testid="studio-statusbar">
        <div className="rm-statusbar-group">
          <span className="rm-statusbar-item rm-tabular" data-testid="studio-stage-info">
            {project.name} · {project.width} × {project.height} ·{' '}
            {Object.keys(project.actions).length} strokes
          </span>
          {statusMessage || externalError ? (
            <span className="rm-statusbar-error" role="status">
              {statusMessage || externalError}
            </span>
          ) : null}
        </div>
        <div className="rm-statusbar-group">
          <span className="rm-statusbar-item rm-tabular">
            Frame {currentFrame} / {project.durationFrames} · {project.fps} fps
          </span>
          <span className="rm-statusbar-item rm-tabular">{Math.round(viewZoom * 100)}%</span>
        </div>
      </footer>
    </div>
  )
}
