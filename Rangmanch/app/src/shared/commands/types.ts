import { z } from 'zod'
import {
  blendModeSchema,
  easingSchema,
  hexColorSchema,
  pointSchema,
  rgbHexColorSchema,
  transformSchema,
  uuidSchema
} from '../schema/primitives'
import {
  keyframePropertySchema,
  keyframeTargetTypeSchema,
  layerTypeSchema,
  pathDataSchema,
  pathStrokeStyleSchema,
  textDataSchema,
  widthProfileStopSchema
} from '../schema/project'
import { selectionShapeSchema } from '../selection'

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

export const smudgeStrokeCommandSchema = z.object({
  type: z.literal('stroke.smudge'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema.optional(),
    celId: uuidSchema,
    brushId: z.string().min(1).default('watercolor-smudge'),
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

export const fillAddCommandSchema = z.object({
  type: z.literal('fill.add'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema.optional(),
    celId: uuidSchema,
    color: rgbHexColorSchema,
    opacity: z.number().min(0.01).max(1),
    x: z.number().finite(),
    y: z.number().finite(),
    tolerance: z.number().min(0).max(255).default(32),
    gapSize: z.number().min(0).max(100).default(2)
  })
})

export const selectionTransformCommandSchema = z.object({
  type: z.literal('selection.transform'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    shape: selectionShapeSchema,
    dx: z.number().finite().default(0),
    dy: z.number().finite().default(0),
    scaleX: z.number().finite().positive().default(1),
    scaleY: z.number().finite().positive().default(1),
    rotationDeg: z.number().finite().default(0),
    flipX: z.boolean().default(false),
    flipY: z.boolean().default(false)
  })
})

export const selectionDeleteCommandSchema = z.object({
  type: z.literal('selection.delete'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    shape: selectionShapeSchema
  })
})

export const selectionPasteCommandSchema = z.object({
  type: z.literal('selection.paste'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    strokes: z
      .array(
        z.object({
          brushId: z.string().min(1).default('pen-gel'),
          color: rgbHexColorSchema,
          size: z.number().min(1).max(1000),
          opacity: z.number().min(0.01).max(1),
          points: z.array(pointSchema).min(1)
        })
      )
      .min(1),
    dx: z.number().finite().default(16),
    dy: z.number().finite().default(16)
  })
})

export const assetImportCommandSchema = z.object({
  type: z.literal('asset.import'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema.optional(),
    asset: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{64}$/),
      kind: z.enum(['image', 'video', 'audio']),
      originalName: z.string().min(1),
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
      seconds: z.number().min(0).finite().optional()
    })
  })
})

export const celAddCommandSchema = z.object({
  type: z.literal('cel.add'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema.optional(),
    layerId: uuidSchema,
    startFrame: z.number().int().min(1),
    holdFrames: z.number().int().min(1).default(1)
  })
})

export const celCopyCommandSchema = z.object({
  type: z.literal('cel.copy'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    sourceCelId: uuidSchema,
    newCelId: uuidSchema.optional(),
    targetStartFrame: z.number().int().min(1)
  })
})

export const celDeleteCommandSchema = z.object({
  type: z.literal('cel.delete'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema
  })
})

export const celHoldCommandSchema = z.object({
  type: z.literal('cel.hold'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    holdFrames: z.number().int().min(1)
  })
})

export const audioTrimCommandSchema = z.object({
  type: z.literal('audio.trim'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    trimIn: z.number().min(0).finite(),
    trimOut: z.number().min(0).finite()
  })
})

export const audioSplitCommandSchema = z.object({
  type: z.literal('audio.split'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    splitFrame: z.number().int().min(1),
    newLayerId: uuidSchema.optional()
  })
})

export const audioVolumeCommandSchema = z.object({
  type: z.literal('audio.volume'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    volume: z.number().min(0).max(2).finite()
  })
})

export const audioFadeCommandSchema = z.object({
  type: z.literal('audio.fade'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    fadeIn: z.number().min(0).finite(),
    fadeOut: z.number().min(0).finite()
  })
})

export const keyframeSetCommandSchema = z.object({
  type: z.literal('keyframe.set'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    targetType: keyframeTargetTypeSchema,
    targetId: uuidSchema,
    property: keyframePropertySchema,
    frame: z.number().int().min(1),
    value: z.union([z.number().finite(), z.tuple([z.number().finite(), z.number().finite()])]),
    easing: easingSchema.default('linear')
  })
})

export const keyframeDeleteCommandSchema = z.object({
  type: z.literal('keyframe.delete'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    targetType: keyframeTargetTypeSchema,
    targetId: uuidSchema,
    property: keyframePropertySchema,
    frame: z.number().int().min(1)
  })
})

export const rigAddBoneCommandSchema = z.object({
  type: z.literal('rig.addBone'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    boneId: uuidSchema.optional(),
    parentId: uuidSchema.nullable().default(null),
    name: z.string().min(1).max(120),
    x: z.number().finite(),
    y: z.number().finite(),
    length: z.number().positive().finite(),
    angle: z.number().finite().default(0)
  })
})

export const rigDeleteBoneCommandSchema = z.object({
  type: z.literal('rig.deleteBone'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    boneId: uuidSchema
  })
})

export const rigAutoWeightsCommandSchema = z.object({
  type: z.literal('rig.autoWeights'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    maxDistance: z.number().positive().default(120)
  })
})

export const rigPaintWeightsCommandSchema = z.object({
  type: z.literal('rig.paintWeights'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    actionId: uuidSchema,
    pointIndex: z.number().int().min(0),
    boneId: uuidSchema,
    weight: z.number().min(0).max(1)
  })
})

export const rigPoseCommandSchema = z.object({
  type: z.literal('rig.pose'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    layerId: uuidSchema,
    boneId: uuidSchema,
    angle: z.number().finite(),
    frame: z.number().int().min(1).optional()
  })
})

export const pathAddCommandSchema = z.object({
  type: z.literal('path.add'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema.optional(),
    celId: uuidSchema,
    path: pathDataSchema
  })
})

export const pathUpdateCommandSchema = z.object({
  type: z.literal('path.update'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    path: pathDataSchema
  })
})

export const pathDeleteCommandSchema = z.object({
  type: z.literal('path.delete'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionId: uuidSchema
  })
})

export const textAddCommandSchema = z.object({
  type: z.literal('text.add'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema.optional(),
    celId: uuidSchema,
    text: textDataSchema
  })
})

export const textUpdateCommandSchema = z.object({
  type: z.literal('text.update'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    text: textDataSchema
  })
})

export const textDeleteCommandSchema = z.object({
  type: z.literal('text.delete'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionId: uuidSchema
  })
})

export const pathTransformCommandSchema = z.object({
  type: z.literal('path.transform'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema.optional(),
    actionIds: z.array(uuidSchema).min(1).optional(),
    dx: z.number().finite().default(0),
    dy: z.number().finite().default(0),
    scaleX: z.number().finite().positive().default(1),
    scaleY: z.number().finite().positive().default(1),
    rotationDeg: z.number().finite().default(0),
    flipX: z.boolean().default(false),
    flipY: z.boolean().default(false),
    pivotX: z.number().finite().optional(),
    pivotY: z.number().finite().optional(),
    scaleStrokeWidth: z.boolean().default(true)
  })
})

export const pathNodeMoveCommandSchema = z.object({
  type: z.literal('path.nodeMove'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    nodeId: uuidSchema,
    x: z.number().finite().optional(),
    y: z.number().finite().optional(),
    inX: z.number().finite().optional(),
    inY: z.number().finite().optional(),
    outX: z.number().finite().optional(),
    outY: z.number().finite().optional()
  })
})

export const pathNodeInsertCommandSchema = z.object({
  type: z.literal('path.nodeInsert'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    subpathIndex: z.number().int().min(0).default(0),
    segmentIndex: z.number().int().min(0),
    t: z.number().min(0.05).max(0.95).default(0.5),
    newNodeId: uuidSchema.optional()
  })
})

export const pathNodeDeleteCommandSchema = z.object({
  type: z.literal('path.nodeDelete'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionId: uuidSchema,
    nodeId: uuidSchema
  })
})

export const pathNodeKindCommandSchema = z.object({
  type: z.literal('path.nodeKind'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    nodeId: uuidSchema,
    kind: z.enum(['corner', 'smooth'])
  })
})

export const pathBreakCommandSchema = z.object({
  type: z.literal('path.break'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    nodeId: uuidSchema
  })
})

export const pathJoinCommandSchema = z.object({
  type: z.literal('path.join'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionIdA: uuidSchema,
    actionIdB: uuidSchema
  })
})

export const shapeAddCommandSchema = z.object({
  type: z.literal('shape.add'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema.optional(),
    celId: uuidSchema,
    shape: z.enum(['rectangle', 'ellipse', 'polygon']),
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite(),
    height: z.number().finite(),
    sides: z.number().int().min(3).max(32).default(6),
    stroke: pathStrokeStyleSchema.nullable().default(null),
    fill: rgbHexColorSchema.nullable().default(null)
  })
})

export const pathFromStrokeCommandSchema = z.object({
  type: z.literal('path.fromStroke'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionId: uuidSchema,
    tolerance: z.number().min(0.5).max(30).default(3.5)
  })
})

export const pathAppearanceCommandSchema = z.object({
  type: z.literal('path.appearance'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    brushId: z.string().min(1).optional(),
    color: rgbHexColorSchema.optional(),
    size: z.number().min(1).max(1000).optional(),
    opacity: z.number().min(0.01).max(1).optional(),
    ends: z.enum(['round', 'butt', 'tapered']).optional(),
    fill: rgbHexColorSchema.nullable().optional(),
    widthProfile: z.array(widthProfileStopSchema).optional()
  })
})

export const pathPathfinderCommandSchema = z.object({
  type: z.literal('path.pathfinder'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionIdA: uuidSchema,
    actionIdB: uuidSchema,
    op: z.enum(['unite', 'subtract', 'intersect', 'exclude', 'divide'])
  })
})

export const regionFillAddCommandSchema = z.object({
  type: z.literal('regionFill.add'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    id: uuidSchema.optional(),
    pathIds: z.array(uuidSchema).min(1),
    x: z.number().finite(),
    y: z.number().finite(),
    color: rgbHexColorSchema
  })
})

export const regionFillDeleteCommandSchema = z.object({
  type: z.literal('regionFill.delete'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    id: uuidSchema
  })
})

export const shapeBuilderApplyCommandSchema = z.object({
  type: z.literal('shapeBuilder.apply'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    mode: z.enum(['merge', 'delete', 'fill']),
    points: z.array(z.object({ x: z.number().finite(), y: z.number().finite() })).min(1),
    color: rgbHexColorSchema.optional()
  })
})

export const textToPathsCommandSchema = z.object({
  type: z.literal('text.toPaths'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionId: uuidSchema
  })
})

export const pathSegmentDeleteCommandSchema = z.object({
  type: z.literal('path.segmentDelete'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionId: uuidSchema,
    subpathIndex: z.number().int().min(0).default(0),
    segmentIndex: z.number().int().min(0)
  })
})

export const pathMergeEndNodesCommandSchema = z.object({
  type: z.literal('path.mergeEndNodes'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    draggedActionId: uuidSchema,
    draggedNodeId: uuidSchema,
    targetActionId: uuidSchema,
    targetNodeId: uuidSchema
  })
})

export const pathDuplicateCommandSchema = z.object({
  type: z.literal('path.duplicate'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionIds: z.array(uuidSchema).min(1),
    dx: z.number().finite().default(20),
    dy: z.number().finite().default(20)
  })
})

export const pathPasteCommandSchema = z.object({
  type: z.literal('path.paste'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    paths: z.array(pathDataSchema).min(1),
    dx: z.number().finite().default(20),
    dy: z.number().finite().default(20)
  })
})

export const pathDeleteManyCommandSchema = z.object({
  type: z.literal('path.deleteMany'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionIds: z.array(uuidSchema).min(1)
  })
})

export const pathGroupCommandSchema = z.object({
  type: z.literal('path.group'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionIds: z.array(uuidSchema).min(2),
    groupId: uuidSchema.optional()
  })
})

export const pathUngroupCommandSchema = z.object({
  type: z.literal('path.ungroup'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionIds: z.array(uuidSchema).min(1)
  })
})

export const pathReorderCommandSchema = z.object({
  type: z.literal('path.reorder'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    celId: uuidSchema,
    actionIds: z.array(uuidSchema).min(1),
    position: z.enum(['front', 'forward', 'backward', 'back'])
  })
})

export const pathSetFlagsCommandSchema = z.object({
  type: z.literal('path.setFlags'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionIds: z.array(uuidSchema).min(1),
    locked: z.boolean().optional(),
    hidden: z.boolean().optional()
  })
})

export const pathNodesMoveCommandSchema = z.object({
  type: z.literal('path.nodesMove'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    nodeIds: z.array(uuidSchema).min(1),
    dx: z.number().finite(),
    dy: z.number().finite()
  })
})

export const pathInsertBetweenSelectedCommandSchema = z.object({
  type: z.literal('path.insertBetweenSelected'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    nodeIds: z.array(uuidSchema).min(2)
  })
})

export const pathSegmentBendCommandSchema = z.object({
  type: z.literal('path.segmentBend'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    subpathIndex: z.number().int().min(0).default(0),
    segmentIndex: z.number().int().min(0),
    t: z.number().min(0.05).max(0.95).default(0.5),
    dx: z.number().finite(),
    dy: z.number().finite()
  })
})

export const pathSegmentKindCommandSchema = z.object({
  type: z.literal('path.segmentKind'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionId: uuidSchema,
    subpathIndex: z.number().int().min(0).default(0),
    segmentIndex: z.number().int().min(0),
    kind: z.enum(['straight', 'curve'])
  })
})

export const pathSetRotationCenterCommandSchema = z.object({
  type: z.literal('path.setRotationCenter'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionIds: z.array(uuidSchema).min(1),
    x: z.number().finite().nullable().optional(),
    y: z.number().finite().nullable().optional()
  })
})

export const pathRotateAroundCenterCommandSchema = z.object({
  type: z.literal('path.rotateAroundCenter'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionIds: z.array(uuidSchema).min(1),
    rotationDeg: z.number().finite(),
    pivotX: z.number().finite().optional(),
    pivotY: z.number().finite().optional(),
    scaleStrokeWidth: z.boolean().default(true)
  })
})

export const pathResetBoxAngleCommandSchema = z.object({
  type: z.literal('path.resetBoxAngle'),
  source: commandSourceSchema.optional(),
  payload: z.object({
    actionIds: z.array(uuidSchema).min(1)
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
  smudgeStrokeCommandSchema,
  removeStrokeCommandSchema,
  fillAddCommandSchema,
  selectionTransformCommandSchema,
  selectionDeleteCommandSchema,
  selectionPasteCommandSchema,
  assetImportCommandSchema,
  celAddCommandSchema,
  celCopyCommandSchema,
  celDeleteCommandSchema,
  celHoldCommandSchema,
  audioTrimCommandSchema,
  audioSplitCommandSchema,
  audioVolumeCommandSchema,
  audioFadeCommandSchema,
  keyframeSetCommandSchema,
  keyframeDeleteCommandSchema,
  rigAddBoneCommandSchema,
  rigDeleteBoneCommandSchema,
  rigAutoWeightsCommandSchema,
  rigPaintWeightsCommandSchema,
  rigPoseCommandSchema,
  pathAddCommandSchema,
  pathUpdateCommandSchema,
  pathDeleteCommandSchema,
  textAddCommandSchema,
  textUpdateCommandSchema,
  textDeleteCommandSchema,
  pathTransformCommandSchema,
  pathNodeMoveCommandSchema,
  pathNodeInsertCommandSchema,
  pathNodeDeleteCommandSchema,
  pathNodeKindCommandSchema,
  pathBreakCommandSchema,
  pathJoinCommandSchema,
  shapeAddCommandSchema,
  pathFromStrokeCommandSchema,
  pathAppearanceCommandSchema,
  pathPathfinderCommandSchema,
  regionFillAddCommandSchema,
  regionFillDeleteCommandSchema,
  shapeBuilderApplyCommandSchema,
  textToPathsCommandSchema,
  pathSegmentDeleteCommandSchema,
  pathMergeEndNodesCommandSchema,
  pathDuplicateCommandSchema,
  pathPasteCommandSchema,
  pathDeleteManyCommandSchema,
  pathGroupCommandSchema,
  pathUngroupCommandSchema,
  pathReorderCommandSchema,
  pathSetFlagsCommandSchema,
  pathNodesMoveCommandSchema,
  pathInsertBetweenSelectedCommandSchema,
  pathSegmentBendCommandSchema,
  pathSegmentKindCommandSchema,
  pathSetRotationCenterCommandSchema,
  pathRotateAroundCenterCommandSchema,
  pathResetBoxAngleCommandSchema
])

export type AppCommand = z.infer<typeof commandSchema>
