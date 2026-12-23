import { AlertCircle } from 'lucide-react'
import { useId, type InputHTMLAttributes, type JSX } from 'react'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
}

export function Input({ label, error, className = '', id, ...rest }: InputProps): JSX.Element {
  const generatedId = useId()
  const inputId = id ?? generatedId

  return (
    <div className="rm-field">
      <label className="rm-field-label" htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? 'true' : undefined}
        className={`rm-input ${className}`.trim()}
        {...rest}
      />
      {error ? (
        <span className="rm-field-error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          {error}
        </span>
      ) : null}
    </div>
  )
}

export interface SliderWithInputProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  onChange: (nextValue: number) => void
}

export function SliderWithInput({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange
}: SliderWithInputProps): JSX.Element {
  const id = useId()
  const clamp = (raw: number): number => Math.min(max, Math.max(min, raw))

  return (
    <div className="rm-slider-row">
      <label className="rm-slider-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="range"
        className="rm-slider-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
      />
      <input
        type="number"
        aria-label={`${label} value`}
        className="rm-slider-num"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const parsed = Number(e.target.value)
          if (!Number.isNaN(parsed)) {
            onChange(clamp(parsed))
          }
        }}
      />
      {unit ? <span className="rm-slider-label">{unit}</span> : null}
    </div>
  )
}
