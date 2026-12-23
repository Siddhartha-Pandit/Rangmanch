import { BookmarkPlus, Pipette } from 'lucide-react'
import { useEffect, useState, type JSX, type PointerEvent } from 'react'
import {
  hexToRgb,
  hsbToRgb,
  hslToRgb,
  normalizeHex,
  rgbToHex,
  rgbToHsb,
  rgbToHsl
} from '../../../shared/color'
import { Button, Input, Panel, ToolButton } from './ui'
import './ColorPickerPanel.css'

export interface ColorPickerPanelProps {
  color: string
  previousColor: string
  recentColors: string[]
  savedSwatches: string[]
  eyedropperActive: boolean
  onChangeColor: (hex: string) => void
  onSaveSwatch: (hex: string) => void
  onActivateEyedropper: () => void
}

export function ColorPickerPanel({
  color,
  previousColor,
  recentColors,
  savedSwatches,
  eyedropperActive,
  onChangeColor,
  onSaveSwatch,
  onActivateEyedropper
}: ColorPickerPanelProps): JSX.Element {
  const rgb = hexToRgb(color) ?? { r: 180, g: 35, b: 60 }
  const hsb = rgbToHsb(rgb)
  const hsl = rgbToHsl(rgb)

  const [hexDraft, setHexDraft] = useState(color)
  const [hexError, setHexError] = useState<string | undefined>(undefined)

  useEffect(() => {
    setHexDraft(color)
    setHexError(undefined)
  }, [color])

  const commitHexDraft = (): void => {
    const normalized = normalizeHex(hexDraft)
    if (!normalized) {
      setHexError('Expected #RRGGBB')
      setHexDraft(color)
      return
    }
    setHexError(undefined)
    onChangeColor(normalized)
  }

  const updateFromSquare = (e: PointerEvent<HTMLDivElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect()
    const s = Math.round(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * 100)
    const b = Math.round(Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height)) * 100)
    onChangeColor(rgbToHex(hsbToRgb({ h: hsb.h, s, b })))
  }

  const updateRgb = (channel: 'r' | 'g' | 'b', raw: string): void => {
    const num = Number(raw)
    if (!Number.isFinite(num) || num < 0 || num > 255) return
    onChangeColor(rgbToHex({ ...rgb, [channel]: Math.round(num) }))
  }

  const updateHsb = (channel: 'h' | 's' | 'b', raw: string): void => {
    const num = Number(raw)
    const max = channel === 'h' ? 360 : 100
    if (!Number.isFinite(num) || num < 0 || num > max) return
    onChangeColor(rgbToHex(hsbToRgb({ ...hsb, [channel]: Math.round(num) })))
  }

  const updateHsl = (channel: 'h' | 's' | 'l', raw: string): void => {
    const num = Number(raw)
    const max = channel === 'h' ? 360 : 100
    if (!Number.isFinite(num) || num < 0 || num > max) return
    onChangeColor(rgbToHex(hslToRgb({ ...hsl, [channel]: Math.round(num) })))
  }

  return (
    <Panel
      title="Color"
      actions={
        <ToolButton
          label="Eyedropper"
          active={eyedropperActive}
          data-testid="eyedropper-btn"
          icon={<Pipette size={20} />}
          onClick={onActivateEyedropper}
        />
      }
    >
      <div className="rm-color-panel" data-testid="color-picker-panel">
        <div className="rm-color-compare">
          <div className="rm-color-pair" title={`Previous ${previousColor} / New ${color}`}>
            <div className="rm-color-half" style={{ backgroundColor: previousColor }} />
            <div className="rm-color-half" style={{ backgroundColor: color }} />
          </div>
          <Button variant="secondary" onClick={() => onSaveSwatch(color)}>
            <BookmarkPlus size={16} />
            Save
          </Button>
        </div>

        <div
          className="rm-sb-square"
          style={{ backgroundColor: `hsl(${hsb.h}, 100%, 50%)` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            updateFromSquare(e)
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) updateFromSquare(e)
          }}
        >
          <div className="rm-sb-white" />
          <div className="rm-sb-black" />
          <div
            className="rm-sb-thumb"
            style={{ left: `${hsb.s}%`, top: `${100 - hsb.b}%` }}
          />
        </div>

        <input
          type="range"
          aria-label="Hue"
          className="rm-hue-slider"
          min={0}
          max={360}
          value={hsb.h}
          onChange={(e) =>
            onChangeColor(rgbToHex(hsbToRgb({ h: Number(e.target.value), s: hsb.s, b: hsb.b })))
          }
        />

        <Input
          label="HEX"
          data-testid="color-hex-input"
          value={hexDraft}
          error={hexError}
          onChange={(e) => {
            setHexDraft(e.target.value)
            const normalized = normalizeHex(e.target.value)
            if (normalized) {
              setHexError(undefined)
              onChangeColor(normalized)
            }
          }}
          onBlur={commitHexDraft}
        />

        <div className="rm-color-grid-3">
          <Input
            label="R"
            type="number"
            min={0}
            max={255}
            data-testid="color-r-input"
            value={rgb.r}
            onChange={(e) => updateRgb('r', e.target.value)}
          />
          <Input
            label="G"
            type="number"
            min={0}
            max={255}
            data-testid="color-g-input"
            value={rgb.g}
            onChange={(e) => updateRgb('g', e.target.value)}
          />
          <Input
            label="B"
            type="number"
            min={0}
            max={255}
            data-testid="color-b-input"
            value={rgb.b}
            onChange={(e) => updateRgb('b', e.target.value)}
          />
        </div>

        <div className="rm-color-grid-3">
          <Input
            label="HSB H"
            type="number"
            min={0}
            max={360}
            data-testid="color-hsb-h-input"
            value={hsb.h}
            onChange={(e) => updateHsb('h', e.target.value)}
          />
          <Input
            label="HSB S"
            type="number"
            min={0}
            max={100}
            value={hsb.s}
            onChange={(e) => updateHsb('s', e.target.value)}
          />
          <Input
            label="HSB B"
            type="number"
            min={0}
            max={100}
            value={hsb.b}
            onChange={(e) => updateHsb('b', e.target.value)}
          />
        </div>

        <div className="rm-color-grid-3">
          <Input
            label="HSL H"
            type="number"
            min={0}
            max={360}
            value={hsl.h}
            onChange={(e) => updateHsl('h', e.target.value)}
          />
          <Input
            label="HSL S"
            type="number"
            min={0}
            max={100}
            value={hsl.s}
            onChange={(e) => updateHsl('s', e.target.value)}
          />
          <Input
            label="HSL L"
            type="number"
            min={0}
            max={100}
            data-testid="color-hsl-l-input"
            value={hsl.l}
            onChange={(e) => updateHsl('l', e.target.value)}
          />
        </div>

        <div className="rm-field">
          <span className="rm-field-label">Saved swatches</span>
          <div className="rm-swatch-grid">
            {savedSwatches.map((hex) => (
              <button
                key={`saved-${hex}`}
                type="button"
                className="rm-swatch-chip"
                title={hex}
                style={{ backgroundColor: hex }}
                onClick={() => onChangeColor(hex)}
              />
            ))}
          </div>
        </div>

        <div className="rm-field">
          <span className="rm-field-label">Recent</span>
          <div className="rm-swatch-grid">
            {recentColors.map((hex) => (
              <button
                key={`recent-${hex}`}
                type="button"
                className="rm-swatch-chip"
                title={hex}
                style={{ backgroundColor: hex }}
                onClick={() => onChangeColor(hex)}
              />
            ))}
          </div>
        </div>
      </div>
    </Panel>
  )
}
