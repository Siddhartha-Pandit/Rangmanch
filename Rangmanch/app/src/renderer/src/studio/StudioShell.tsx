import {
  Bone,
  Bot,
  Brush,
  Check,
  ChevronRight,
  Droplet,
  Eraser,
  FilePlus2,
  FolderOpen,
  FolderUp,
  Home,
  Lasso,
  Layers as LayersIcon,
  Maximize2,
  Moon,
  PaintBucket,
  Palette,
  PanelBottomClose,
  Redo2,
  RotateCw,
  Save,
  Settings,
  Sun,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
  Download
} from 'lucide-react'
import { useEffect, useRef, useState, type JSX } from 'react'
import type { McpActionLogEntry } from '../../../main/mcp/server'
import type { Project, StrokePoint } from '../../../shared/schema'
import type { SelectionShape } from '../../../shared/selection'
import { StudioCanvas, type SelectionToolMode } from '../canvas/StudioCanvas'
import { AIActivityPanel } from '../components/AIActivityPanel'
import { BrushLibraryPanel } from '../components/BrushLibraryPanel'
import { ColorPickerPanel } from '../components/ColorPickerPanel'
import { ExportDialog } from '../components/ExportDialog'
import { LayersPanel } from '../components/LayersPanel'
import { SettingsDialog } from '../components/SettingsDialog'
import { Button, Dialog, Panel, SliderWithInput, ToolButton } from '../components/ui'
import { NewProjectDialog } from '../screens/NewProjectDialog'
import type { ThemeMode } from '../theme/tokens'
import './StudioShell.css'

import { TimelinePanel } from '../components/TimelinePanel'

export type StudioTool = 'brush' | 'eraser' | 'smudge' | 'fill' | 'selection' | 'eyedropper'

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
  const [fileMenuOpen, setFileMenuOpen] = useState(false)
  const [themeSubmenuOpen, setThemeSubmenuOpen] = useState(false)
  const [newProjectOpen, setNewProjectOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [manchMode, setManchMode] = useState(false)
  const [selectedBoneId, setSelectedBoneId] = useState<string | null>(null)
  const [previousColor, setPreviousColor] = useState(brushColor)
  const [timelineOpen, setTimelineOpen] = useState(true)
  const fileMenuRef = useRef<HTMLDivElement | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [selectionMode, setSelectionMode] = useState<SelectionToolMode>('rectangle')
  const [selectionShape, setSelectionShape] = useState<SelectionShape | null>(null)
  const [fillGapSize, setFillGapSize] = useState(4)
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
    if (!fileMenuOpen) return
    const handleOutside = (e: MouseEvent): void => {
      if (fileMenuRef.current && !fileMenuRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false)
        setThemeSubmenuOpen(false)
      }
    }
    window.addEventListener('mousedown', handleOutside)
    return () => window.removeEventListener('mousedown', handleOutside)
  }, [fileMenuOpen])

  const toggleRightPanel = (panel: 'layers' | 'color' | 'brushes' | 'ai'): void => {
    setManchMode(false)
    setRightPanelMode((prev) => (prev === panel ? null : panel))
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        onSave(e.shiftKey)
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault()
        onOpenProject()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        setExportOpen(true)
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) onRedo()
        else onUndo()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        onRedo()
      } else if (e.key.toLowerCase() === 'b') {
        setActiveTool('brush')
      } else if (e.key.toLowerCase() === 'e') {
        setActiveTool('eraser')
      } else if (e.key.toLowerCase() === 'g') {
        setActiveTool('fill')
      } else if (e.key.toLowerCase() === 'l') {
        setActiveTool('selection')
      } else if (e.key === ' ') {
        e.preventDefault()
        onTogglePlay()
      } else if (e.key === '0') {
        fitView()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onUndo, onRedo, onSave, onOpenProject, onTogglePlay])

  return (
    <div className="rm-studio" data-testid="studio-shell">
      <header className="rm-topbar" data-testid="studio-topbar">
        <div className="rm-topbar-group">
          <span className="rm-brand">Rangmanch{isDirty ? ' *' : ''}</span>

          <div className="rm-file-menu-wrap" ref={fileMenuRef}>
            <Button
              variant="secondary"
              data-testid="file-menu-btn"
              onClick={() => {
                setFileMenuOpen((v) => !v)
                setThemeSubmenuOpen(false)
              }}
            >
              File
            </Button>

            {fileMenuOpen ? (
              <div className="rm-menu-dropdown" role="menu" data-testid="file-menu-dropdown">
                <button
                  type="button"
                  className="rm-menu-item"
                  data-testid="file-new-btn"
                  onClick={() => {
                    setFileMenuOpen(false)
                    setNewProjectOpen(true)
                  }}
                >
                  <span className="rm-menu-item-left">
                    <FilePlus2 size={16} /> New project
                  </span>
                </button>
                <button
                  type="button"
                  className="rm-menu-item"
                  data-testid="file-open-btn"
                  onClick={() => {
                    setFileMenuOpen(false)
                    onOpenProject()
                  }}
                >
                  <span className="rm-menu-item-left">
                    <FolderOpen size={16} /> Open project...
                  </span>
                  <span className="rm-menu-shortcut">Ctrl+O</span>
                </button>
                <button
                  type="button"
                  className="rm-menu-item"
                  data-testid="save-btn"
                  onClick={() => {
                    setFileMenuOpen(false)
                    onSave(false)
                  }}
                >
                  <span className="rm-menu-item-left">
                    <Save size={16} /> Save
                  </span>
                  <span className="rm-menu-shortcut">Ctrl+S</span>
                </button>
                <button
                  type="button"
                  className="rm-menu-item"
                  data-testid="save-as-btn"
                  onClick={() => {
                    setFileMenuOpen(false)
                    onSave(true)
                  }}
                >
                  <span className="rm-menu-item-left">
                    <Save size={16} /> Save as...
                  </span>
                  <span className="rm-menu-shortcut">Ctrl+Shift+S</span>
                </button>
                <button
                  type="button"
                  className="rm-menu-item"
                  data-testid="autosave-toggle-btn"
                  onClick={() => onToggleAutoSave()}
                >
                  <span className="rm-menu-item-left">
                    {autoSaveEnabled ? <Check size={16} /> : <span style={{ width: 16 }} />} Auto-save
                  </span>
                  <span className="rm-menu-shortcut">{autoSaveEnabled ? 'On' : 'Off'}</span>
                </button>

                <div className="rm-menu-sep" />

                <button
                  type="button"
                  className="rm-menu-item"
                  data-testid="import-media-btn"
                  onClick={() => {
                    setFileMenuOpen(false)
                    onImportMedia()
                  }}
                >
                  <span className="rm-menu-item-left">
                    <FolderUp size={16} /> Import media...
                  </span>
                </button>
                <button
                  type="button"
                  className="rm-menu-item"
                  data-testid="export-btn"
                  onClick={() => {
                    setFileMenuOpen(false)
                    setExportOpen(true)
                  }}
                >
                  <span className="rm-menu-item-left">
                    <Download size={16} /> Export...
                  </span>
                  <span className="rm-menu-shortcut">Ctrl+E</span>
                </button>

                <div className="rm-menu-sep" />

                <div
                  className="rm-menu-submenu-wrap"
                  onMouseEnter={() => setThemeSubmenuOpen(true)}
                  onMouseLeave={() => setThemeSubmenuOpen(false)}
                >
                  <button
                    type="button"
                    className="rm-menu-item"
                    data-testid="file-theme-btn"
                    onClick={() => setThemeSubmenuOpen((v) => !v)}
                  >
                    <span className="rm-menu-item-left">
                      {theme === 'light' ? <Sun size={16} /> : <Moon size={16} />} Theme
                    </span>
                    <ChevronRight size={14} />
                  </button>
                  {themeSubmenuOpen ? (
                    <div className="rm-menu-submenu" role="menu">
                      <button
                        type="button"
                        className="rm-menu-item"
                        data-testid="theme-light-btn"
                        onClick={() => {
                          if (theme !== 'light') onToggleTheme()
                          setFileMenuOpen(false)
                          setThemeSubmenuOpen(false)
                        }}
                      >
                        <span className="rm-menu-item-left">
                          {theme === 'light' ? <Check size={16} /> : <span style={{ width: 16 }} />} Light
                        </span>
                      </button>
                      <button
                        type="button"
                        className="rm-menu-item"
                        data-testid="theme-dark-btn"
                        onClick={() => {
                          if (theme !== 'dark') onToggleTheme()
                          setFileMenuOpen(false)
                          setThemeSubmenuOpen(false)
                        }}
                      >
                        <span className="rm-menu-item-left">
                          {theme === 'dark' ? <Check size={16} /> : <span style={{ width: 16 }} />} Dark
                        </span>
                      </button>
                    </div>
                  ) : null}
                </div>

                <button
                  type="button"
                  className="rm-menu-item"
                  onClick={() => {
                    setFileMenuOpen(false)
                    setSettingsOpen(true)
                  }}
                >
                  <span className="rm-menu-item-left">
                    <Settings size={16} /> Settings...
                  </span>
                </button>
                <button
                  type="button"
                  className="rm-menu-item"
                  data-testid="home-btn"
                  onClick={() => {
                    setFileMenuOpen(false)
                    onGoHome()
                  }}
                >
                  <span className="rm-menu-item-left">
                    <Home size={16} /> Start screen
                  </span>
                </button>
              </div>
            ) : null}
          </div>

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
            <span className="rm-empty-hint rm-tabular" data-testid="studio-stage-info">
              {project.name} · {project.width} × {project.height} ·{' '}
              {Object.keys(project.actions).length} strokes
            </span>
            {statusMessage || externalError ? (
              <span className="rm-field-error" role="status">
                {statusMessage || externalError}
              </span>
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
              viewZoom={viewZoom}
              viewPanX={viewPanX}
              viewPanY={viewPanY}
              viewRotationDeg={viewRotationDeg}
              aiDrawingStroke={aiDrawingStroke}
              aiIsDrawing={aiIsDrawing}
              manchMode={manchMode}
              selectedBoneId={selectedBoneId}
              onSelectBone={setSelectedBoneId}
              onChangeSelectionShape={setSelectionShape}
              onCommitStroke={(celId, points) =>
                onCommitStroke(celId, brushSize, brushOpacity, points)
              }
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
    </div>
  )
}
