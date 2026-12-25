import { useEffect, useRef, useState, type JSX } from 'react'
import type { McpActionLogEntry } from '../../main/mcp/server'
import type { RangmanchBridge } from '../../preload/index'
import { runProgressiveAiStroke } from '../../shared/aiDrawing'
import type { StrokePoint } from '../../shared/schema'
import { WebAudioMixer } from './audio/WebAudioMixer'
import { Button, Dialog } from './components/ui'
import { StartScreen } from './screens/StartScreen'
import { useProjectStore } from './store/projectStore'
import { StudioShell } from './studio/StudioShell'
import type { ThemeMode } from './theme/tokens'

function getSystemTheme(): ThemeMode {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

export function App(): JSX.Element {
  const [themePreference, setThemePreference] = useState<'system' | 'light' | 'dark'>('system')
  const [systemTheme, setSystemTheme] = useState<ThemeMode>(getSystemTheme)
  const theme: ThemeMode = themePreference === 'system' ? systemTheme : themePreference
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
  const autoSaveEnabled = useProjectStore((s) => s.autoSaveEnabled)
  const setAutoSaveEnabled = useProjectStore((s) => s.setAutoSaveEnabled)
  const openProjectDialog = useProjectStore((s) => s.openProjectDialog)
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
  const [pendingAiApproval, setPendingAiApproval] = useState<string | null>(null)
  const [aiPaused, setAiPaused] = useState(false)
  const [aiIsDrawing, setAiIsDrawing] = useState(false)
  const [aiDrawingStroke, setAiDrawingStroke] = useState<{
    color: string
    size: number
    opacity: number
    points: StrokePoint[]
  } | null>(null)
  const aiPausedRef = useRef(false)
  const aiStoppedRef = useRef(false)
  const [aiLogs, setAiLogs] = useState<McpActionLogEntry[]>([])

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return
    const onChange = (e: MediaQueryListEvent): void => {
      setSystemTheme(e.matches ? 'dark' : 'light')
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    void bridge?.syncMenuState?.({ theme: themePreference, autoSave: autoSaveEnabled })
  }, [theme, themePreference, autoSaveEnabled])

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a') {
        const target = e.target as HTMLElement | null
        const isEditable =
          Boolean(target) &&
          (target!.tagName === 'INPUT' ||
            target!.tagName === 'TEXTAREA' ||
            target!.isContentEditable)
        if (!isEditable) {
          e.preventDefault()
        }
      }
    }
    window.addEventListener('keydown', handleGlobalKeyDown, true)
    return () => window.removeEventListener('keydown', handleGlobalKeyDown, true)
  }, [])

  useEffect(() => {
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge?.onMenuAction) return
    return bridge.onMenuAction((action) => {
      if (action === 'theme:system') setThemePreference('system')
      else if (action === 'theme:light') setThemePreference('light')
      else if (action === 'theme:dark') setThemePreference('dark')
      else if (action === 'edit:select-all') {
        const active = document.activeElement as HTMLElement | null
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
          ;(active as HTMLInputElement | HTMLTextAreaElement).select()
        }
      }
    })
  }, [])

  useEffect(() => {
    void refreshRecentAndRecovery()
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge) return
    const unsubs: Array<() => void> = []

    if (bridge.onOpenRgmFile) {
      unsubs.push(
        bridge.onOpenRgmFile((filePath) => {
          void openProjectPath(filePath)
        })
      )
    }
    if (bridge.onMcpApprovalRequest) {
      unsubs.push(
        bridge.onMcpApprovalRequest((clientInfo) => {
          setPendingAiApproval(clientInfo)
        })
      )
    }
    if (bridge.onMcpLog) {
      unsubs.push(
        bridge.onMcpLog((entry) => {
          setAiLogs((prev) => [entry, ...prev].slice(0, 100))
        })
      )
    }
    if (bridge.onMcpToolCall) {
      unsubs.push(
        bridge.onMcpToolCall(async ({ reqId, name, args }) => {
          try {
            const store = useProjectStore.getState()
            if (name === 'project.create') {
              const created = store.createProject({
                name: typeof args['name'] === 'string' ? args['name'] : undefined,
                width: typeof args['width'] === 'number' ? args['width'] : undefined,
                height: typeof args['height'] === 'number' ? args['height'] : undefined,
                fps: typeof args['fps'] === 'number' ? args['fps'] : undefined
              })
              await bridge.sendMcpToolResult(reqId, { ok: true, data: { projectId: created.id } })
              return
            }
            if (name === 'project.get') {
              await bridge.sendMcpToolResult(reqId, { ok: true, data: store.project })
              return
            }
            if (name === 'command.undo') {
              const res = store.undo()
              await bridge.sendMcpToolResult(reqId, res.ok ? { ok: true } : { ok: false, error: res.error })
              return
            }
            if (name === 'command.redo') {
              const res = store.redo()
              await bridge.sendMcpToolResult(reqId, res.ok ? { ok: true } : { ok: false, error: res.error })
              return
            }
            if (name === 'command.execute') {
              const res = store.dispatchCommand({ ...args, source: 'ai' })
              await bridge.sendMcpToolResult(reqId, res.ok ? { ok: true } : { ok: false, error: res.error })
              return
            }
            if (name === 'canvas.snapshot') {
              const canvas = document.querySelector('[data-testid="studio-canvas"]') as HTMLCanvasElement | null
              const dataUrl = canvas ? canvas.toDataURL('image/png') : ''
              await bridge.sendMcpToolResult(reqId, { ok: true, data: { dataUrl } })
              return
            }
            if (name === 'ai.draw') {
              if (!store.processor) {
                await bridge.sendMcpToolResult(reqId, { ok: false, error: 'No active project' })
                return
              }
              aiStoppedRef.current = false
              setAiIsDrawing(true)
              const pts = Array.isArray(args['points']) ? (args['points'] as StrokePoint[]) : []
              const res = await runProgressiveAiStroke(
                store.processor,
                {
                  brushId: typeof args['brushId'] === 'string' ? args['brushId'] : undefined,
                  color: typeof args['color'] === 'string' ? args['color'] : undefined,
                  size: typeof args['size'] === 'number' ? args['size'] : undefined,
                  opacity: typeof args['opacity'] === 'number' ? args['opacity'] : undefined,
                  points: pts
                },
                {
                  isPaused: () => aiPausedRef.current,
                  isStopped: () => aiStoppedRef.current,
                  onProgressPoints: (partial, color, size, opacity) => {
                    setAiDrawingStroke(
                      partial.length > 0 ? { color, size, opacity, points: partial } : null
                    )
                  }
                }
              )
              setAiIsDrawing(false)
              setAiDrawingStroke(null)
              if (res.ok) {
                useProjectStore.setState({ project: store.processor.getProject(), isDirty: true })
                await bridge.sendMcpToolResult(reqId, { ok: true, data: { actionId: res.actionId } })
              } else {
                await bridge.sendMcpToolResult(reqId, { ok: false, error: res.error })
              }
              return
            }
            if (name.startsWith('path.')) {
              const res = store.dispatchCommand({ type: name, source: 'ai', payload: args })
              await bridge.sendMcpToolResult(reqId, res)
              return
            }
            await bridge.sendMcpToolResult(reqId, { ok: false, error: `Unknown tool: ${name}` })
          } catch (err) {
            await bridge.sendMcpToolResult(reqId, {
              ok: false,
              error: err instanceof Error ? err.message : 'Tool error'
            })
          }
        })
      )
    }

    return () => {
      unsubs.forEach((fn) => fn())
    }
  }, [refreshRecentAndRecovery, openProjectPath])

  useEffect(() => {
    const filePath = useProjectStore.getState().filePath
    if (!isDirty || !autoSaveEnabled || !filePath) return
    const timer = window.setTimeout(() => {
      void saveCurrentProject(false)
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [isDirty, autoSaveEnabled, project, saveCurrentProject])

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

  const toggleTheme = (): void =>
    setThemePreference((prev) => {
      const current = prev === 'system' ? systemTheme : prev
      return current === 'light' ? 'dark' : 'light'
    })

  const approvalModal = (
    <Dialog
      open={Boolean(pendingAiApproval)}
      title="Allow AI connection?"
      disableClose
      onClose={() => {}}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
              void bridge?.replyMcpApproval(false)
              setPendingAiApproval(null)
            }}
          >
            Deny
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
              void bridge?.replyMcpApproval(true)
              setPendingAiApproval(null)
            }}
          >
            Allow
          </Button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        An external AI client ({pendingAiApproval}) is requesting control of Rangmanch over MCP.
      </p>
    </Dialog>
  )

  if (screen === 'studio' && project && activeLayerId) {
    return (
      <>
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
          autoSaveEnabled={autoSaveEnabled}
          onToggleAutoSave={() => setAutoSaveEnabled(!autoSaveEnabled)}
          onOpenProject={() => void openProjectDialog()}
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
          aiConnected={true}
          aiPaused={aiPaused}
          aiIsDrawing={aiIsDrawing}
          aiDrawingStroke={aiDrawingStroke}
          aiLogs={aiLogs}
          onToggleAiPause={() => {
            const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
            const next = !aiPaused
            aiPausedRef.current = next
            setAiPaused(next)
            void bridge?.setMcpPaused(next)
          }}
          onStopAi={() => {
            const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
            aiStoppedRef.current = true
            setAiIsDrawing(false)
            setAiDrawingStroke(null)
            void bridge?.stopMcpAi()
          }}
          onDisconnectAi={() => {
            const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
            void bridge?.disconnectMcp()
          }}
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
        {approvalModal}
      </>
    )
  }

  return (
    <>
      <StartScreen theme={theme} onToggleTheme={toggleTheme} />
      {approvalModal}
    </>
  )
}
