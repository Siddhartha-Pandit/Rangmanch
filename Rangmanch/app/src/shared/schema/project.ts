import { z } from 'zod'
import {
  blendModeSchema,
  easingSchema,
  hexColorSchema,
  isoDateTimeSchema,
  pointSchema,
  rgbHexColorSchema,
  transformSchema,
  uuidSchema
} from './primitives'

export const manifestFileEntrySchema = z.object({
  path: z.string().min(1),
  size: z.number().int().min(0),
  sha256: z.string().regex(/^[0-9a-fA-F]{64}$/, 'Expected SHA-256 hex digest')
})

export const manifestSchema = z.object({
  format: z.literal('rangmanch'),
  version: z.number().int().min(1),
  appVersion: z.string().min(1),
  files: z.array(manifestFileEntrySchema)
})

export type Manifest = z.infer<typeof manifestSchema>

export const layerTypeSchema = z.enum(['drawing', 'image', 'video', 'audio', 'group'])
export type LayerType = z.infer<typeof layerTypeSchema>

export const mediaSettingsSchema = z.object({
  trimIn: z.number().min(0).finite(),
  trimOut: z.number().min(0).finite(),
  speed: z.number().positive().finite(),
  volume: z.number().min(0).max(2).finite(),
  fadeIn: z.number().min(0).finite(),
  fadeOut: z.number().min(0).finite()
})

export type MediaSettings = z.infer<typeof mediaSettingsSchema>

export const layerSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1).max(120),
  type: layerTypeSchema,
  parentId: uuidSchema.nullable(),
  visible: z.boolean(),
  locked: z.boolean(),
  clipped: z.boolean(),
  opacity: z.number().min(0).max(1),
  blendMode: blendModeSchema,
  startFrame: z.number().int().min(1),
  duration: z.number().int().min(1),
  transform: transformSchema,
  assetId: z.string().min(1).nullable(),
  rigId: uuidSchema.nullable(),
  mediaSettings: mediaSettingsSchema.optional()
})

export type Layer = z.infer<typeof layerSchema>

export const celSchema = z.object({
  id: uuidSchema,
  layerId: uuidSchema,
  startFrame: z.number().int().min(1),
  holdFrames: z.number().int().min(1),
  actionIds: z.array(uuidSchema)
})

export type Cel = z.infer<typeof celSchema>

export const assetKindSchema = z.enum(['image', 'video', 'audio'])

export const assetSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{64}$/, 'Asset ID must be a SHA-256 hex digest'),
  kind: assetKindSchema,
  originalName: z.string().min(1),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  seconds: z.number().min(0).finite().optional()
})

export type Asset = z.infer<typeof assetSchema>

export const actionTypeSchema = z.enum(['stroke', 'erase', 'smudge', 'fill', 'path', 'text'])

export const pathNodeSchema = z.object({
  id: uuidSchema,
  x: z.number().finite(),
  y: z.number().finite(),
  inX: z.number().finite().default(0),
  inY: z.number().finite().default(0),
  outX: z.number().finite().default(0),
  outY: z.number().finite().default(0),
  kind: z.enum(['corner', 'smooth']).default('corner')
})

export type PathNode = z.infer<typeof pathNodeSchema>

export const subpathSchema = z.object({
  closed: z.boolean().default(false),
  nodes: z.array(pathNodeSchema).min(2)
})

export type Subpath = z.infer<typeof subpathSchema>

export const pathStrokeStyleSchema = z.object({
  brushId: z.string().min(1).default('pen-gel'),
  color: rgbHexColorSchema,
  size: z.number().min(1).max(1000),
  opacity: z.number().min(0.01).max(1),
  seed: z.number().int().default(1),
  ends: z.enum(['round', 'butt', 'tapered']).default('round')
})

export type PathStrokeStyle = z.infer<typeof pathStrokeStyleSchema>

export const widthProfileStopSchema = z.object({
  t: z.number().min(0).max(1),
  factor: z.number().min(0).max(4)
})

export const pathDataSchema = z.object({
  subpaths: z.array(subpathSchema).min(1),
  stroke: pathStrokeStyleSchema.nullable(),
  fill: rgbHexColorSchema.nullable().default(null),
  widthProfile: z.array(widthProfileStopSchema).default([]),
  groupId: uuidSchema.nullable().optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
  rotationCenter: z.object({ x: z.number().finite(), y: z.number().finite() }).nullable().optional(),
  boxAngleDeg: z.number().finite().optional()
})

export type PathData = z.infer<typeof pathDataSchema>

export const regionFillSchema = z.object({
  id: uuidSchema,
  pathIds: z.array(uuidSchema).min(1),
  x: z.number().finite(),
  y: z.number().finite(),
  color: rgbHexColorSchema
})

export type RegionFill = z.infer<typeof regionFillSchema>

export const textAlignSchema = z.enum(['left', 'center', 'right'])

export const textDataSchema = z.object({
  content: z.string().min(1),
  fontId: z.string().min(1).default('Mukta'),
  size: z.number().min(4).max(1000).default(48),
  x: z.number().finite(),
  y: z.number().finite(),
  spacing: z.number().finite().default(0),
  align: textAlignSchema.default('left'),
  color: rgbHexColorSchema
})

export type TextData = z.infer<typeof textDataSchema>

export const fillParamsSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  tolerance: z.number().min(0).max(255),
  gapSize: z.number().min(0).max(100)
})

export const drawingActionSchema = z.object({
  id: uuidSchema,
  type: actionTypeSchema,
  brushId: z.string().min(1).optional(),
  color: rgbHexColorSchema,
  size: z.number().min(1).max(1000),
  opacity: z.number().min(0.01).max(1),
  seed: z.number().int(),
  transform: transformSchema,
  source: z.enum(['user', 'ai']),
  pointOffset: z.number().int().min(0),
  pointCount: z.number().int().min(0),
  fill: fillParamsSchema.optional()
})

export type DrawingAction = z.infer<typeof drawingActionSchema>

export const brushSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  group: z.string().min(1),
  tip: z.string().min(1),
  spacing: z.number().min(0.01).max(10),
  jitter: z.number().min(0).max(1),
  scatter: z.number().min(0).max(1),
  grain: z.number().min(0).max(1),
  wetness: z.number().min(0).max(1),
  mixing: z.number().min(0).max(1),
  pressureCurve: z.array(z.number().min(0).max(1)).min(2)
})

export type Brush = z.infer<typeof brushSchema>

export const boneSchema = z.object({
  id: uuidSchema,
  parentId: uuidSchema.nullable(),
  name: z.string().min(1).max(120),
  x: z.number().finite(),
  y: z.number().finite(),
  length: z.number().positive().finite(),
  angle: z.number().finite()
})

export type Bone = z.infer<typeof boneSchema>

export const rigSchema = z.object({
  id: uuidSchema,
  layerId: uuidSchema,
  bones: z.array(boneSchema)
})

export type Rig = z.infer<typeof rigSchema>

export const weightSchema = z.object({
  actionId: uuidSchema,
  pointIndex: z.number().int().min(0).optional(),
  nodeId: uuidSchema.optional(),
  boneIds: z.array(uuidSchema).min(1).max(4),
  values: z.array(z.number().min(0).max(1)).min(1).max(4)
})

export type Weight = z.infer<typeof weightSchema>

export const keyframeTargetTypeSchema = z.enum(['layer', 'bone', 'camera'])
export const keyframePropertySchema = z.enum(['position', 'scale', 'rotation', 'opacity'])

export const keyframeSchema = z.object({
  targetType: keyframeTargetTypeSchema,
  targetId: uuidSchema,
  property: keyframePropertySchema,
  frame: z.number().int().min(1),
  value: z.union([z.number().finite(), z.tuple([z.number().finite(), z.number().finite()])]),
  easing: easingSchema
})

export type Keyframe = z.infer<typeof keyframeSchema>

export const cameraSchema = z.object({
  id: uuidSchema,
  x: z.number().finite(),
  y: z.number().finite(),
  zoom: z.number().positive().finite(),
  rotation: z.number().finite()
})

export type Camera = z.infer<typeof cameraSchema>

export const projectSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1).max(120),
  width: z.number().int().min(64).max(8192),
  height: z.number().int().min(64).max(8192),
  fps: z.number().int().min(1).max(60),
  background: hexColorSchema.nullable(),
  durationFrames: z.number().int().min(1),
  layerOrder: z.array(uuidSchema),
  layers: z.record(uuidSchema, layerSchema),
  cels: z.record(uuidSchema, celSchema),
  actions: z.record(uuidSchema, drawingActionSchema).default({}),
  strokePoints: z.record(uuidSchema, z.array(pointSchema)).default({}),
  paths: z.record(uuidSchema, pathDataSchema).default({}),
  texts: z.record(uuidSchema, textDataSchema).default({}),
  regionFills: z.record(uuidSchema, regionFillSchema).default({}),
  assets: z.record(z.string().min(1), assetSchema),
  rigs: z.record(uuidSchema, rigSchema),
  weights: z.record(uuidSchema, z.array(weightSchema)).default({}),
  keyframes: z.array(keyframeSchema),
  camera: cameraSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema
})

export type Project = z.infer<typeof projectSchema>
