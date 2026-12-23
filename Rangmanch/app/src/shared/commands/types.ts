import { z } from 'zod'
import {
  blendModeSchema,
  hexColorSchema,
  pointSchema,
  rgbHexColorSchema,
  transformSchema,
  uuidSchema
} from '../schema/primitives'
import { layerTypeSchema } from '../schema/project'

export const commandSourceSchema = z.enum(['user', 'ai']).default('user')

export const addLayerCommandSchema = z.object({
  type: z.literal('layer.add'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    id: uuidSchema.optional(),
    name: z.string().min(1).max(120),
    layerType: layerTypeSchema.default('drawing'),
    parentId: uuidSchema.nullable().default(null),
    index: z.number().int().min(0).optional()
  })
})

export const deleteLayerCommandSchema = z.object({
  type: z.literal('layer.delete'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema
  })
})

export const renameLayerCommandSchema = z.object({
  type: z.literal('layer.rename'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    name: z.string().min(1).max(120)
  })
})

export const reorderLayerCommandSchema = z.object({
  type: z.literal('layer.reorder'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    toIndex: z.number().int().min(0)
  })
})

export const updateLayerCommandSchema = z.object({
  type: z.literal('layer.update'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    visible: z.boolean().optional(),
    locked: z.boolean().optional(),
    clipped: z.boolean().optional(),
    opacity: z.number().min(0).max(1).optional(),
    blendMode: blendModeSchema.optional(),
    startFrame: z.number().int().min(1).optional(),
    duration: z.number().int().min(1).optional(),
    transform: transformSchema.partial().optional()
  })
})

export const duplicateLayerCommandSchema = z.object({
  type: z.literal('layer.duplicate'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    newLayerId: uuidSchema.optional()
  })
})

export const mergeLayersCommandSchema = z.object({
  type: z.literal('layer.merge'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    sourceLayerId: uuidSchema,
    targetLayerId: uuidSchema
  })
})

export const groupLayersCommandSchema = z.object({
  type: z.literal('layer.group'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    groupId: uuidSchema.optional(),
    name: z.string().min(1).max(120).default('Group'),
    layerIds: z.array(uuidSchema).min(1)
  })
})

export const updateProjectCommandSchema = z.object({
  type: z.literal('project.update'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    name: z.string().min(1).max(120).optional(),
    fps: z.number().int().min(1).max(60).optional(),
    background: hexColorSchema.nullable().optional(),
    durationFrames: z.number().int().min(1).optional()
  })
})

export const addStrokeCommandSchema = z.object({
  type: z.literal('stroke.add'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema.optional(),
    celId: uuidSchema,
    brushId: z.string().min(1).default('pen-gel'),
    color: rgbHexColorSchema,
    size: z.number().min(1).max(1000),
    opacity: z.number().min(0.01).max(1),
    seed: z.number().int().optional(),
    points: z.array(pointSchema).min(1)
  })
})

export const eraseStrokeCommandSchema = z.object({
  type: z.literal('stroke.erase'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema.optional(),
    celId: uuidSchema,
    brushId: z.string().min(1).default('eraser-soft'),
    size: z.number().min(1).max(1000),
    opacity: z.number().min(0.01).max(1),
    seed: z.number().int().optional(),
    points: z.array(pointSchema).min(1)
  })
})

export const removeStrokeCommandSchema = z.object({
  type: z.literal('stroke.remove'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionId: uuidSchema
  })
})

export const commandSchema = z.discriminatedUnion('type', [
  addLayerCommandSchema,
  deleteLayerCommandSchema,
  renameLayerCommandSchema,
  reorderLayerCommandSchema,
  updateLayerCommandSchema,
  duplicateLayerCommandSchema,
  mergeLayersCommandSchema,
  groupLayersCommandSchema,
  updateProjectCommandSchema,
  addStrokeCommandSchema,
  eraseStrokeCommandSchema,
  removeStrokeCommandSchema
])

export type AppCommand = z.infer<typeof commandSchema>
