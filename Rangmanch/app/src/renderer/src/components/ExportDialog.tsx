import { useEffect, useState, type JSX } from 'react'
import type { ExportFormat } from '../../../main/export/exporter'
import type { RangmanchBridge } from '../../../preload/index'
import type { Project } from '../../../shared/schema'
import { Button, Dialog, Input } from './ui'

export interface ExportDialogProps {
  open: boolean
  project: Project
  captureCanvasPng: () => string
  onClose: () => void
}

const FORMAT_OPTIONS: Array<{ id: ExportFormat; label: string; note: string }> = [
  { id: 'mp4', label: 'MP4 Video', note: 'H.264 video with audio' },
  { id: 'gif', label: 'Animated GIF', note: 'Looping image (no sound)' },
  { id: 'png-sequence', label: 'PNG Sequence', note: 'One PNG per frame' },
  { id: 'png', label: 'Single Image (PNG)', note: 'Current frame' },
  { id: 'svg', label: 'SVG Vector', note: 'Vector paths + embedded texture' }
]

export function ExportDialog({
  open,
  project,
  captureCanvasPng,
  onClose
}: ExportDialogProps): JSX.Element | null {
  const [format, setFormat] = useState<ExportFormat>('mp4')
  const [width, setWidth] = useState(String(project.width))
  const [height, setHeight] = useState(String(project.height))
  const [startFrame, setStartFrame] = useState('1')
  const [endFrame, setEndFrame] = useState(String(project.durationFrames))
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [doneMsg, setDoneMsg] = useState<string | null>(null)

  useEffect(() => {
    setWidth(String(project.width))
    setHeight(String(project.height))
    setEndFrame(String(project.durationFrames))
  }, [project.width, project.height, project.durationFrames])

  useEffect(() => {
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge?.onExportProgress) return
    return bridge.onExportProgress((pct) => setProgress(pct))
  }, [])

  if (!open) return null

  const w = Number(width)
  const h = Number(height)
  const sf = Math.max(1, Number(startFrame) || 1)
  const ef = Math.max(sf, Number(endFrame) || project.durationFrames)
  const frameCount = format === 'png' || format === 'svg' ? 1 : ef - sf + 1
  const estMb = ((w * h * 0.12 * frameCount) / (1024 * 1024)).toFixed(1)

  const handleExport = async (): Promise<void> => {
    const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
    if (!bridge) return
    setExporting(true)
    setErrorMsg(null)
    setDoneMsg(null)
    setProgress(5)

    const framePng = captureCanvasPng()
    const framePngDataUrls = Array.from({ length: frameCount }, () => framePng)

    const res = await bridge.exportProject({
      project,
      format,
      width: Number.isFinite(w) && w >= 64 ? w : project.width,
      height: Number.isFinite(h) && h >= 64 ? h : project.height,
      startFrame: sf,
      endFrame: ef,
      framePngDataUrls
    })

    setExporting(false)
    if (res.ok) {
      setProgress(100)
      setDoneMsg(`Exported to ${res.outputPath}`)
    } else if (!res.canceled && res.error) {
      setErrorMsg(res.error)
    }
  }

  const handleCancel = async (): Promise<void> => {
    if (exporting) {
      const bridge = (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
      await bridge?.cancelExport()
      setExporting(false)
    }
    onClose()
  }

  return (
    <Dialog
      open={open}
      title="Export"
      disableClose={exporting}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" data-testid="export-cancel-btn" onClick={() => void handleCancel()}>
            Cancel
          </Button>
          <Button
            variant="primary"
            data-testid="export-confirm-btn"
            disabled={exporting}
            onClick={() => void handleExport()}
          >
            {exporting ? `Exporting ${progress}%` : 'Export'}
          </Button>
        </>
      }
    >
      <div className="rm-new-form" data-testid="export-dialog">
        <div className="rm-field">
          <span className="rm-field-label">Format</span>
          <div className="rm-chip-row">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="rm-chip-btn"
                data-active={format === opt.id ? 'true' : 'false'}
                data-testid={`export-fmt-${opt.id}`}
                onClick={() => setFormat(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="rm-empty-hint">
            {FORMAT_OPTIONS.find((o) => o.id === format)?.note}
          </span>
        </div>

        <div className="rm-size-row">
          <Input
            label="Width (px)"
            type="number"
            min={64}
            max={8192}
            value={width}
            onChange={(e) => setWidth(e.target.value)}
          />
          <Input
            label="Height (px)"
            type="number"
            min={64}
            max={8192}
            value={height}
            onChange={(e) => setHeight(e.target.value)}
          />
        </div>

        {format !== 'png' && format !== 'svg' ? (
          <div className="rm-size-row">
            <Input
              label="Start frame"
              type="number"
              min={1}
              max={project.durationFrames}
              value={startFrame}
              onChange={(e) => setStartFrame(e.target.value)}
            />
            <Input
              label="End frame"
              type="number"
              min={1}
              max={project.durationFrames}
              value={endFrame}
              onChange={(e) => setEndFrame(e.target.value)}
            />
          </div>
        ) : null}

        <span className="rm-empty-hint rm-tabular">
          Estimated size: ~{estMb} MB ({frameCount} {frameCount === 1 ? 'frame' : 'frames'})
        </span>

        {exporting ? (
          <progress value={progress} max={100} style={{ width: '100%' }} />
        ) : null}
        {errorMsg ? (
          <span className="rm-field-error" role="alert">
            {errorMsg}
          </span>
        ) : null}
        {doneMsg ? <span style={{ color: 'var(--rm-success)' }}>{doneMsg}</span> : null}
      </div>
    </Dialog>
  )
}
