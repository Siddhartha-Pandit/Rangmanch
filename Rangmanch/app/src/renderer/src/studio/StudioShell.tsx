import {
  Bone,
  Bot,
  Brush,
  Download,
  Droplet,
  Eraser,
  FolderUp,
  Home,
  Lasso,
  Maximize2,
  Moon,
  PaintBucket,
  PanelBottomClose,
  PanelRightClose,
  Play,
  Plus,
  Redo2,
  Repeat,
  Save,
  Sun,
  Undo2,
  ZoomIn
} from 'lucide-react'
import { useEffect, useState, type JSX } from 'react'
import type { Project, StrokePoint } from '../../../shared/schema'
import { StudioCanvas } from '../canvas/StudioCanvas'
import { ColorPickerPanel } from '../components/ColorPickerPanel'
import { LayersPanel } from '../components/LayersPanel'
import { Button, Panel, SliderWithInput, ToolButton } from '../components/ui'
import type { ThemeMode } from '../theme/tokens'
import './StudioShell.css'

export type StudioTool = 'brush' | 'eraser' | 'smudge' | 'fill' | 'selection' | 'eyedropper'

export interface StudioShellProps {
  theme: ThemeMode
  onToggleTheme: () => void
  onGoHome: () => void
  project: Project
  activeLayerId: string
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
  onSave: (forceSaveAs?: boolean) => void
  onSelectLayer: (layerId: string) => void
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
  activeLayerId,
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
  onSave,
  onSelectLayer,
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
  const [colorPickerOpen, setColorPickerOpen] = useState(false)
  const [previousColor, setPreviousColor] = useState(brushColor)
  const [rightOpen, setRightOpen] = useState(true)
  const [timelineOpen, setTimelineOpen] = useState(true)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const isEraser = activeTool === 'eraser'
  const currentSize = isEraser ? eraserSize : brushSize
  const currentOpacity = isEraser ? eraserOpacity : brushOpacity

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        onSave(e.shiftKey)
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
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onUndo, onRedo, onSave])

  return (
    <div className="rm-studio" data-testid="studio-shell">
      <header className="rm-topbar" data-testid="studio-topbar">
        <div className="rm-topbar-group">
          <span className="rm-brand">Rangmanch{isDirty ? ' *' : ''}</span>
          <ToolButton label="Home" data-testid="home-btn" icon={<Home size={20} />} onClick={onGoHome} />
          <ToolButton
            label="Save"
            shortcut="Ctrl+S"
            data-testid="save-btn"
            icon={<Save size={20} />}
            onClick={() => onSave(false)}
          />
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
          <ToolButton label="Zoom" icon={<ZoomIn size={20} />} />
          <ToolButton label="Fit view" shortcut="0" icon={<Maximize2 size={20} />} />
          <Button variant="secondary">
            <FolderUp size={20} />
            Import
          </Button>
          <Button variant="primary">
            <Download size={20} />
            Export
          </Button>
        </div>

        <div className="rm-topbar-group">
          <Button variant="secondary">
            <Bone size={20} />
            Manch
          </Button>
          <ToolButton label="AI status" icon={<Bot size={20} />} />
          <ToolButton
            label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
            data-testid="theme-toggle"
            icon={theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
            onClick={onToggleTheme}
          />
          <ToolButton
            label="Toggle layers panel"
            icon={<PanelRightClose size={20} />}
            active={rightOpen}
            onClick={() => setRightOpen((v) => !v)}
          />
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
              onClick={() => setActiveTool('brush')}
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
              active={activeTool === 'fill'}
              icon={<PaintBucket size={20} />}
              onClick={() => setActiveTool('fill')}
            />
            <ToolButton
              label="Selection"
              shortcut="L"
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
              setColorPickerOpen((v) => !v)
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
            <span className="rm-empty-hint rm-tabular" data-testid="studio-stage-info">
              {project.name} · {project.width} × {project.height} ·{' '}
              {Object.keys(project.actions).length} strokes
            </span>
            {statusMessage ? (
              <span className="rm-field-error" role="status">
                {statusMessage}
              </span>
            ) : null}
          </div>

          <div className="rm-canvas-stage-area">
            <StudioCanvas
              project={project}
              activeLayerId={activeLayerId}
              activeTool={activeTool}
              eraserMode={eraserMode}
              brushColor={brushColor}
              toolSize={currentSize}
              toolOpacity={currentOpacity}
              onCommitStroke={(celId, points) =>
                onCommitStroke(celId, brushSize, brushOpacity, points)
              }
              onCommitErase={(celId, points) =>
                onCommitErase(celId, eraserSize, eraserOpacity, points)
              }
              onRemoveStroke={onRemoveStroke}
              onPickColor={(hex) => {
                onChangeColor(hex)
                setActiveTool('brush')
              }}
              onDrawBlocked={(msg) => setStatusMessage(msg)}
            />
          </div>
        </main>

        {rightOpen ? (
          <aside className="rm-right-col" data-testid="studio-right-col">
            {colorPickerOpen ? (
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
      </div>

      {timelineOpen ? (
        <section className="rm-timeline-dock" data-testid="studio-timeline">
          <Panel
            title="Timeline"
            actions={
              <div className="rm-timeline-controls">
                <ToolButton label="Play" shortcut="Space" icon={<Play size={20} />} />
                <ToolButton label="Loop" icon={<Repeat size={20} />} />
                <ToolButton label="Add frame" icon={<Plus size={20} />} />
              </div>
            }
          >
            <p className="rm-empty-hint rm-tabular">Frame 1 / 1 · {project.fps} fps</p>
          </Panel>
        </section>
      ) : null}
    </div>
  )
}
