import { useEffect, useState, type JSX } from 'react'
import type { RangmanchBridge } from '../../preload/index'
import { StartScreen } from './screens/StartScreen'
import { useProjectStore } from './store/projectStore'
import { StudioShell } from './studio/StudioShell'
import type { ThemeMode } from './theme/tokens'

function getInitialTheme(): ThemeMode {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

export function App(): JSX.Element {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme)
  const screen = useProjectStore((s) => s.screen)
  const project = useProjectStore((s) => s.project)
  const activeLayerId = useProjectStore((s) => s.activeLayerId)
  const activeBrushId = useProjectStore((s) => s.activeBrushId)
  const currentFrame = useProjectStore((s) => s.currentFrame)
  const isPlaying = useProjectStore((s) => s.isPlaying)
  const loopPlayback = useProjectStore((s) => s.loopPlayback)
  const onionSkin = useProjectStore((s) => s.onionSkin)
  const brushColor = useProjectStore((s) => s.brushColor)
  const brushSize = useProjectStore((s) => s.brushSize)
  const brushOpacity = useProjectStore((s) => s.brushOpacity)
  const eraserSize = useProjectStore((s) => s.eraserSize)
  const eraserOpacity = useProjectStore((s) => s.eraserOpacity)
  const eraserMode = useProjectStore((s) => s.eraserMode)
  const recentColors = useProjectStore((s) => s.recentColors)
  const savedSwatches = useProjectStore((s) => s.savedSwatches)
  const setBrushColor = useProjectStore((s) => s.setBrushColor)
  const setActiveBrushId = useProjectStore((s) => s.setActiveBrushId)
  const setActiveLayerId = useProjectStore((s) => s.setActiveLayerId)
  const setCurrentFrame = useProjectStore((s) => s.setCurrentFrame)
  const setIsPlaying = useProjectStore((s) => s.setIsPlaying)
  const setLoopPlayback = useProjectStore((s) => s.setLoopPlayback)
  const setOnionSkin = useProjectStore((s) => s.setOnionSkin)
  const saveSwatch = useProjectStore((s) => s.saveSwatch)
  const setBrushSize = useProjectStore((s) => s.setBrushSize)
  const setBrushOpacity = useProjectStore((s) => s.setBrushOpacity)
  const setEraserSize = useProjectStore((s) => s.setEraserSize)
  const setEraserOpacity = useProjectStore((s) => s.setEraserOpacity)
  const setEraserMode = useProjectStore((s) => s.setEraserMode)
  const dispatchCommand = useProjectStore((s) => s.dispatchCommand)
  const undo = useProjectStore((s) => s.undo)
  const redo = useProjectStore((s) => s.redo)
  const canUndo = useProjectStore((s) => s.canUndo())
  const canRedo = useProjectStore((s) => s.canRedo())
  const isDirty = useProjectStore((s) => s.isDirty)
  const saveCurrentProject = useProjectStore((s) => s.saveCurrentProject)
  const assetDataUrls = useProjectStore((s) => s.assetDataUrls)
  const importMediaDialog = useProjectStore((s) => s.importMediaDialog)
  const importMediaPath = useProjectStore((s) => s.importMediaPath)
  const refreshRecentAndRecovery = useProjectStore((s) => s.refreshRecentAndRecovery)
  const openProjectPath = useProjectStore((s) => s.openProjectPath)
  const triggerAutosave = useProjectStore((s) => s.triggerAutosave)
  const goHome = useProjectStore((s) => s.goHome)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useEffect(() => {
    void refreshRecentAndRecovery()
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge?.onOpenRgmFile) return
    return bridge.onOpenRgmFile((filePath) => {
      void openProjectPath(filePath)
    })
  }, [refreshRecentAndRecovery, openProjectPath])

  useEffect(() => {
    if (!isDirty) return
    const timer = window.setTimeout(() => {
      void triggerAutosave()
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [isDirty, project, triggerAutosave])

  useEffect(() => {
    if (!isPlaying || !project) return
    const intervalMs = Math.max(16, 1000 / project.fps)
    const id = window.setInterval(() => {
      const state = useProjectStore.getState()
      const maxFrame = state.project?.durationFrames ?? 1
      if (state.currentFrame >= maxFrame) {
        if (state.loopPlayback) {
          state.setCurrentFrame(1)
        } else {
          state.setIsPlaying(false)
        }
      } else {
        state.setCurrentFrame(state.currentFrame + 1)
      }
    }, intervalMs)
    return () => window.clearInterval(id)
  }, [isPlaying, project])

  const toggleTheme = (): void => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))

  if (screen === 'studio' && project && activeLayerId) {
    return (
      <StudioShell
        theme={theme}
        onToggleTheme={toggleTheme}
        onGoHome={goHome}
        project={project}
        assetDataUrls={assetDataUrls}
        activeLayerId={activeLayerId}
        activeBrushId={activeBrushId}
        currentFrame={currentFrame}
        isPlaying={isPlaying}
        loopPlayback={loopPlayback}
        onionSkin={onionSkin}
        brushColor={brushColor}
        brushSize={brushSize}
        brushOpacity={brushOpacity}
        eraserSize={eraserSize}
        eraserOpacity={eraserOpacity}
        eraserMode={eraserMode}
        recentColors={recentColors}
        savedSwatches={savedSwatches}
        canUndo={canUndo}
        canRedo={canRedo}
        isDirty={isDirty}
        onSave={(forceSaveAs) => void saveCurrentProject(forceSaveAs)}
        onImportMedia={() => void importMediaDialog()}
        onDropMediaPath={(p) => void importMediaPath(p)}
        onSelectLayer={setActiveLayerId}
        onSelectBrush={setActiveBrushId}
        onSelectFrame={setCurrentFrame}
        onTogglePlay={() => setIsPlaying(!isPlaying)}
        onToggleLoop={() => setLoopPlayback(!loopPlayback)}
        onToggleOnionSkin={() => setOnionSkin(!onionSkin)}
        onCommand={dispatchCommand}
        onChangeColor={setBrushColor}
        onSaveSwatch={saveSwatch}
        onChangeBrushSize={setBrushSize}
        onChangeBrushOpacity={setBrushOpacity}
        onChangeEraserSize={setEraserSize}
        onChangeEraserOpacity={setEraserOpacity}
        onChangeEraserMode={setEraserMode}
        onUndo={() => undo()}
        onRedo={() => redo()}
        onCommitStroke={(celId, size, opacity, points) =>
          dispatchCommand({
            type: 'stroke.add',
            payload: {
              celId,
              brushId: activeBrushId,
              color: brushColor,
              size,
              opacity: opacity / 100,
              points
            }
          })
        }
        onCommitErase={(celId, size, opacity, points) =>
          dispatchCommand({
            type: 'stroke.erase',
            payload: {
              celId,
              brushId: 'eraser-soft',
              size,
              opacity: opacity / 100,
              points
            }
          })
        }
        onRemoveStroke={(celId, actionId) =>
          dispatchCommand({
            type: 'stroke.remove',
            payload: { celId, actionId }
          })
        }
      />
    )
  }

  return <StartScreen theme={theme} onToggleTheme={toggleTheme} />
}
