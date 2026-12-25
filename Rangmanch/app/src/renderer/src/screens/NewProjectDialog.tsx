import { FolderOpen, Lock, Unlock } from 'lucide-react'
import { useState, type JSX } from 'react'
import type { RangmanchBridge } from '../../../preload/index'
import {
  BACKGROUND_PRESETS,
  FPS_PRESETS,
  SIZE_PRESETS,
  type SizePreset
} from '../../../shared/presets'
import { Button, Card, Dialog, Input, ToolButton } from '../components/ui'
import { useProjectStore } from '../store/projectStore'

export interface NewProjectDialogProps {
  open: boolean
  onClose: () => void
}

const MIN_DIM = 64
const MAX_DIM = 8192
const MIN_FPS = 1
const MAX_FPS = 60

export function NewProjectDialog({ open, onClose }: NewProjectDialogProps): JSX.Element {
  const createProject = useProjectStore((s) => s.createProject)

  const [name, setName] = useState('')
  const [savePath, setSavePath] = useState('')
  const [selectedPresetId, setSelectedPresetId] = useState<string>('16:9')
  const [widthInput, setWidthInput] = useState('1920')
  const [heightInput, setHeightInput] = useState('1080')
  const [aspectLocked, setAspectLocked] = useState(true)
  const [fpsInput, setFpsInput] = useState('24')
  const [background, setBackground] = useState<string | null>('#FFFFFF')

  const parsedWidth = Number(widthInput)
  const parsedHeight = Number(heightInput)
  const parsedFps = Number(fpsInput)

  const widthError =
    !Number.isInteger(parsedWidth) || parsedWidth < MIN_DIM || parsedWidth > MAX_DIM
      ? `Width must be ${MIN_DIM}–${MAX_DIM} px`
      : undefined

  const heightError =
    !Number.isInteger(parsedHeight) || parsedHeight < MIN_DIM || parsedHeight > MAX_DIM
      ? `Height must be ${MIN_DIM}–${MAX_DIM} px`
      : undefined

  const fpsError =
    !Number.isInteger(parsedFps) || parsedFps < MIN_FPS || parsedFps > MAX_FPS
      ? `FPS must be ${MIN_FPS}–${MAX_FPS}`
      : undefined

  const hasErrors = Boolean(widthError || heightError || fpsError)

  const selectPreset = (preset: SizePreset): void => {
    setSelectedPresetId(preset.id)
    setWidthInput(String(preset.width))
    setHeightInput(String(preset.height))
  }

  const handleWidthChange = (val: string): void => {
    setSelectedPresetId('custom')
    const prevW = Number(widthInput)
    const prevH = Number(heightInput)
    setWidthInput(val)
    const nextW = Number(val)
    if (aspectLocked && prevW > 0 && prevH > 0 && Number.isFinite(nextW) && nextW > 0) {
      setHeightInput(String(Math.round((nextW * prevH) / prevW)))
    }
  }

  const handleHeightChange = (val: string): void => {
    setSelectedPresetId('custom')
    const prevW = Number(widthInput)
    const prevH = Number(heightInput)
    setHeightInput(val)
    const nextH = Number(val)
    if (aspectLocked && prevW > 0 && prevH > 0 && Number.isFinite(nextH) && nextH > 0) {
      setWidthInput(String(Math.round((nextH * prevW) / prevH)))
    }
  }

  const handleChooseSavePath = async (): Promise<void> => {
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge?.chooseSavePath) return
    const res = await bridge.chooseSavePath(name.trim() || 'Untitled')
    if (!res.canceled && res.filePath) {
      setSavePath(res.filePath)
    }
  }

  const handleCreate = async (): Promise<void> => {
    if (hasErrors) {
      return
    }
    const proj = createProject({
      name: name.trim() || 'Untitled',
      width: parsedWidth,
      height: parsedHeight,
      fps: parsedFps,
      background
    })
    const trimmedPath = savePath.trim()
    if (trimmedPath) {
      const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
      if (bridge?.saveProject) {
        const res = await bridge.saveProject(proj, trimmedPath, false)
        if (res.ok) {
          useProjectStore.setState({
            filePath: res.filePath,
            isDirty: false,
            lastSavedAt: new Date().toISOString(),
            recentProjects: res.recent,
            statusError: null
          })
        }
      }
    }
    onClose()
  }

  return (
    <Dialog
      open={open}
      title="New project"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            data-testid="create-project-btn"
            disabled={hasErrors}
            onClick={() => void handleCreate()}
          >
            Create
          </Button>
        </>
      }
    >
      <div className="rm-new-form">
        <Input
          label="Project name"
          placeholder="Untitled"
          value={name}
          onChange={(e) => setName(e.target.value)}
          data-testid="project-name-input"
        />

        <div className="rm-size-row" style={{ alignItems: 'flex-end' }}>
          <Input
            label="Save location"
            placeholder="Choose .rgm path (optional)"
            value={savePath}
            onChange={(e) => setSavePath(e.target.value)}
            data-testid="project-save-path-input"
          />
          <Button
            variant="secondary"
            data-testid="choose-save-path-btn"
            onClick={() => void handleChooseSavePath()}
          >
            <FolderOpen size={16} />
            Browse
          </Button>
        </div>

        <div className="rm-field">
          <span className="rm-field-label">Size presets</span>
          <div className="rm-preset-grid">
            {SIZE_PRESETS.map((preset) => {
              const maxSide = Math.max(preset.width, preset.height)
              const boxW = Math.max(16, Math.round((preset.width / maxSide) * 40))
              const boxH = Math.max(16, Math.round((preset.height / maxSide) * 40))

              return (
                <Card
                  key={preset.id}
                  selected={selectedPresetId === preset.id}
                  className="rm-preset-card"
                  data-testid={`preset-${preset.id}`}
                  onClick={() => selectPreset(preset)}
                >
                  <div className="rm-preset-shape-box">
                    <div
                      className="rm-preset-shape"
                      style={{ width: `${boxW}px`, height: `${boxH}px` }}
                    />
                  </div>
                  <span className="rm-preset-label">{preset.label}</span>
                  <span className="rm-preset-dims rm-tabular">
                    {preset.width} × {preset.height}
                  </span>
                </Card>
              )
            })}
          </div>
        </div>

        <div className="rm-size-row">
          <Input
            label="Width (px)"
            type="number"
            min={MIN_DIM}
            max={MAX_DIM}
            value={widthInput}
            error={widthError}
            onChange={(e) => handleWidthChange(e.target.value)}
            data-testid="project-width-input"
          />
          <ToolButton
            label={aspectLocked ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
            active={aspectLocked}
            icon={aspectLocked ? <Lock size={20} /> : <Unlock size={20} />}
            onClick={() => setAspectLocked((v) => !v)}
          />
          <Input
            label="Height (px)"
            type="number"
            min={MIN_DIM}
            max={MAX_DIM}
            value={heightInput}
            error={heightError}
            onChange={(e) => handleHeightChange(e.target.value)}
            data-testid="project-height-input"
          />
        </div>

        <div className="rm-field">
          <span className="rm-field-label">Frame rate (fps)</span>
          <div className="rm-chip-row">
            {FPS_PRESETS.map((fps) => (
              <button
                key={fps}
                type="button"
                className="rm-chip-btn rm-tabular"
                data-active={parsedFps === fps ? 'true' : 'false'}
                onClick={() => setFpsInput(String(fps))}
              >
                {fps}
              </button>
            ))}
          </div>
          <Input
            label="Custom fps"
            type="number"
            min={MIN_FPS}
            max={MAX_FPS}
            value={fpsInput}
            error={fpsError}
            onChange={(e) => setFpsInput(e.target.value)}
            data-testid="project-fps-input"
          />
        </div>

        <div className="rm-field">
          <span className="rm-field-label">Background</span>
          <div className="rm-chip-row">
            {BACKGROUND_PRESETS.map((bg) => (
              <button
                key={bg.id}
                type="button"
                className="rm-chip-btn"
                data-active={background === bg.value ? 'true' : 'false'}
                onClick={() => setBackground(bg.value)}
              >
                {bg.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  )
}
