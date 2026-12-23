import { useEffect, useRef, useState, type JSX } from 'react'
import type { RangmanchBridge } from '../../preload/index'
import { WebAudioMixer } from './audio/WebAudioMixer'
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
  const statusError = useProjectStore((s) => s.statusError)
  const importMediaDialog = useProjectStore((s) => s.importMediaDialog)
  const importMediaPath = useProjectStore((s) => s.importMediaPath)
  const refreshRecentAndRecovery = useProjectStore((s) => s.refreshRecentAndRecovery)
  const openProjectPath = useProjectStore((s) => s.openProjectPath)
  const triggerAutosave = useProjectStore((s) => s.triggerAutosave)
  const goHome = useProjectStore((s) => s.goHome)

  const mixerRef = useRef<WebAudioMixer | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const [isRecordingAudio, setIsRecordingAudio] = useState(false)
  const [micError, setMicError] = useState<string | null>(null)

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
    if (!mixerRef.current) {
      mixerRef.current = new WebAudioMixer()
    }
    if (!isPlaying || !project) {
      mixerRef.current.stop()
      return
    }
    void mixerRef.current.startPlayback(project, currentFrame, assetDataUrls)
    const intervalMs = Math.max(16, 1000 / project.fps)
    const id = window.setInterval(() => {
      const state = useProjectStore.getState()
      const maxFrame = state.project?.durationFrames ?? 1
      if (state.currentFrame >= maxFrame) {
        if (state.loopPlayback) {
          state.setCurrentFrame(1)
          void mixerRef.current?.startPlayback(state.project!, 1, state.assetDataUrls)
        } else {
          state.setIsPlaying(false)
        }
      } else {
        state.setCurrentFrame(state.currentFrame + 1)
      }
    }, intervalMs)
    return () => {
      window.clearInterval(id)
      mixerRef.current?.stop()
    }
  }, [isPlaying, project])

  const handleRecordAudio = async (): Promise<void> => {
    if (isRecordingAudio && recorderRef.current) {
      recorderRef.current.stop()
      setIsRecordingAudio(false)
      return
    }
    try {
      setMicError(null)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const chunks: Blob[] = []
      const recorder = new MediaRecorder(stream)
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data)
      }
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        const reader = new FileReader()
        reader.onload = async () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : ''
          if (!dataUrl) return
          const buf = await blob.arrayBuffer()
          const hashBuf = await globalThis.crypto.subtle.digest('SHA-256', buf)
          const id = Array.from(new Uint8Array(hashBuf))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('')
          const layerId = globalThis.crypto.randomUUID()
          dispatchCommand({
            type: 'asset.import',
            payload: {
              layerId,
              asset: {
                id,
                kind: 'audio',
                originalName: `Voice ${new Date().toLocaleTimeString()}.webm`
              }
            }
          })
          useProjectStore.setState((s) => ({
            activeLayerId: layerId,
            assetDataUrls: { ...s.assetDataUrls, [id]: dataUrl }
          }))
        }
        reader.readAsDataURL(blob)
      }
      recorderRef.current = recorder
      recorder.start()
      setIsRecordingAudio(true)
    } catch {
      setMicError('Microphone access denied. Allow microphone access in system settings to record.')
      setIsRecordingAudio(false)
    }
  }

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
        onRecordAudio={() => void handleRecordAudio()}
        isRecordingAudio={isRecordingAudio}
        externalError={micError || statusError}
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
