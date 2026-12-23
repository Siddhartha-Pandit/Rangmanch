import { z } from 'zod'

export const uuidSchema = z.string().uuid()

export const hexColorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, 'Expected hex color (#RRGGBB or #RRGGBBAA)')

export const rgbHexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Expected #RRGGBB hex color')

export const isoDateTimeSchema = z.string().datetime({ offset: true }).or(z.string().datetime())

export const transformSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  scaleX: z.number().finite().positive(),
  scaleY: z.number().finite().positive(),
  rotation: z.number().finite()
})

export type Transform = z.infer<typeof transformSchema>

export const DEFAULT_TRANSFORM: Transform = {
  x: 0,
  y: 0,
  scaleX: 1,
  scaleY: 1,
  rotation: 0
}

export const blendModeSchema = z.enum([
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'soft-light',
  'hard-light'
])

export type BlendMode = z.infer<typeof blendModeSchema>

export const easingSchema = z.enum(['linear', 'easeIn', 'easeOut', 'easeInOut', 'hold'])

export type Easing = z.infer<typeof easingSchema>

export const pointSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  pressure: z.number().min(0).max(1),
  tiltX: z.number().min(-90).max(90),
  tiltY: z.number().min(-90).max(90),
  time: z.number().min(0).finite()
})

export type StrokePoint = z.infer<typeof pointSchema>
