import {
  DEFAULT_TRANSFORM,
  validateProject,
  type Bone,
  type Cel,
  type DrawingAction,
  type Layer,
  type Project,
  type Rig,
  type StrokePoint,
  type Weight
} from '../schema'
import {
  bendSegmentInSubpath,
  breakSubpathAtNode,
  createEllipsePath,
  createPolygonPath,
  createRectPath,
  deleteNodeKeepShape,
  deleteSegmentInSubpath,
  fitPathFromPoints,
  getOrientedPathsBounds,
  getPathBounds,
  getSelectionBoxGroups,
  insertMidpointsInSelectedSegments,
  insertNodeInSubpath,
  setNodeKind,
  setSegmentKindInSubpath,
  transformPathData
} from '../paths'
import { computeAutoPathWeights, computeAutoWeights, wouldCreateBoneCycle } from '../rigging'
import { splitStrokeBySelection, transformStrokePoints } from '../selection'
import {
  booleanOpPaths,
  extractPlanarRegions,
  mergeRegionCycles,
  pointInPolygon,
  polygonsToPathData
} from '../vectorOps'
import { commandSchema, type AppCommand } from './types'

function newId(): string {
  return globalThis.crypto.randomUUID()
}

export interface CreateProjectOptions {
  name?: string
  width?: number
  height?: number
  fps?: number
  background?: string | null
}

export function createEmptyProject(options: CreateProjectOptions = {}): Project {
  const now = new Date().toISOString()
  const projectId = newId()
  const layerId = newId()
  const celId = newId()
  const cameraId = newId()

  const rawName = options.name?.trim()
  const name = rawName && rawName.length > 0 ? rawName : 'Untitled'

  const layer: Layer = {
    id: layerId,
    name: 'Layer 1',
    type: 'drawing',
    parentId: null,
    visible: true,
    locked: false,
    clipped: false,
    opacity: 1,
    blendMode: 'normal',
    startFrame: 1,
    duration: 1,
    transform: { ...DEFAULT_TRANSFORM },
    assetId: null,
    rigId: null
  }

  const cel: Cel = {
    id: celId,
    layerId,
    startFrame: 1,
    holdFrames: 1,
    actionIds: []
  }

  const project: Project = {
    id: projectId,
    name,
    width: options.width ?? 1920,
    height: options.height ?? 1080,
    fps: options.fps ?? 24,
    background: options.background === undefined ? '#FFFFFF' : options.background,
    durationFrames: 1,
    layerOrder: [layerId],
    layers: { [layerId]: layer },
    cels: { [celId]: cel },
    actions: {},
    strokePoints: {},
    paths: {},
    texts: {},
    regionFills: {},
    assets: {},
    rigs: {},
    weights: {},
    keyframes: [],
    camera: {
      id: cameraId,
      x: 0,
      y: 0,
      zoom: 1,
      rotation: 0
    },
    createdAt: now,
    updatedAt: now
  }

  const checked = validateProject(project)
  if (!checked.ok) {
    throw new Error(`Invalid initial project options: ${checked.errors.join('; ')}`)
  }
  return checked.data
}

export type CommandResult =
  | { ok: true; project: Project }
  | { ok: false; error: string }

interface HistoryEntry {
  before: Project
  after: Project
  command: AppCommand
}

export class CommandProcessor {
  private project: Project
  private undoStack: HistoryEntry[] = []
  private redoStack: HistoryEntry[] = []
  private readonly maxHistory: number

  constructor(initialProject: Project, maxHistory = 200) {
    if (maxHistory < 100) {
      throw new Error('Undo history must hold at least 100 steps')
    }
    const checked = validateProject(initialProject)
    if (!checked.ok) {
      throw new Error(`Invalid initial project: ${checked.errors.join('; ')}`)
    }
    this.project = checked.data
    this.maxHistory = maxHistory
  }

  getProject(): Project {
    return this.project
  }

  canUndo(): boolean {
    return this.undoStack.length > 0
  }

  canRedo(): boolean {
    return this.redoStack.length > 0
  }

  getHistorySize(): number {
    return this.undoStack.length
  }

  getRedoSize(): number {
    return this.redoStack.length
  }

  execute(rawCommand: unknown): CommandResult {
    const parsed = commandSchema.safeParse(rawCommand)
    if (!parsed.success) {
      const msg = parsed.error.issues
        .map((i) => `${i.path.join('.') || 'command'}: ${i.message}`)
        .join('; ')
      return { ok: false, error: msg }
    }

    const command = parsed.data
    const applied = this.applyCommand(this.project, command)
    if (!applied.ok) {
      return applied
    }

    const validated = validateProject(applied.project)
    if (!validated.ok) {
      return { ok: false, error: validated.errors.join('; ') }
    }

    this.undoStack.push({
      before: this.project,
      after: validated.data,
      command
    })
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift()
    }
    this.redoStack = []
    this.project = validated.data

    return { ok: true, project: this.project }
  }

  undo(): CommandResult {
    const entry = this.undoStack.pop()
    if (!entry) {
      return { ok: false, error: 'Nothing to undo' }
    }
    this.redoStack.push(entry)
    this.project = entry.before
    return { ok: true, project: this.project }
  }

  redo(): CommandResult {
    const entry = this.redoStack.pop()
    if (!entry) {
      return { ok: false, error: 'Nothing to redo' }
    }
    this.undoStack.push(entry)
    this.project = entry.after
    return { ok: true, project: this.project }
  }

  private applyCommand(current: Project, command: AppCommand): CommandResult {
    const now = new Date().toISOString()

    switch (command.type) {
      case 'layer.add': {
        const layerId = command.payload.id ?? newId()
        if (current.layers[layerId]) {
          return { ok: false, error: `Layer "${layerId}" already exists` }
        }
        const newLayer: Layer = {
          id: layerId,
          name: command.payload.name,
          type: command.payload.layerType,
          parentId: command.payload.parentId,
          visible: true,
          locked: false,
          clipped: false,
          opacity: 1,
          blendMode: 'normal',
          startFrame: 1,
          duration: current.durationFrames,
          transform: { ...DEFAULT_TRANSFORM },
          assetId: null,
          rigId: null
        }

        const nextOrder = [...current.layerOrder]
        const insertIndex = command.payload.index ?? nextOrder.length
        if (insertIndex > nextOrder.length) {
          return { ok: false, error: `Insert index ${insertIndex} is out of bounds` }
        }
        nextOrder.splice(insertIndex, 0, layerId)

        const nextCels = { ...current.cels }
        if (newLayer.type === 'drawing') {
          const celId = newId()
          nextCels[celId] = {
            id: celId,
            layerId,
            startFrame: 1,
            holdFrames: 1,
            actionIds: []
          }
        }

        return {
          ok: true,
          project: {
            ...current,
            layerOrder: nextOrder,
            layers: { ...current.layers, [layerId]: newLayer },
            cels: nextCels,
            updatedAt: now
          }
        }
      }

      case 'layer.delete': {
        const target = current.layers[command.payload.layerId]
        if (!target) {
          return { ok: false, error: `Layer "${command.payload.layerId}" not found` }
        }
        if (target.locked) {
          return { ok: false, error: `Layer "${target.name}" is locked` }
        }
        if (target.type === 'drawing') {
          const drawingCount = Object.values(current.layers).filter(
            (l) => l.type === 'drawing'
          ).length
          if (drawingCount <= 1) {
            return { ok: false, error: 'Cannot delete the last drawing layer' }
          }
        }

        const nextLayers = { ...current.layers }
        delete nextLayers[target.id]

        // Detach any children if deleting a group
        for (const [id, layer] of Object.entries(nextLayers)) {
          if (layer.parentId === target.id) {
            nextLayers[id] = { ...layer, parentId: null }
          }
        }

        const nextCels: Record<string, Cel> = {}
        const removedActionIds = new Set<string>()
        for (const [celId, cel] of Object.entries(current.cels)) {
          if (cel.layerId !== target.id) {
            nextCels[celId] = cel
          } else {
            for (const aid of cel.actionIds) {
              removedActionIds.add(aid)
            }
          }
        }

        const nextActions: Record<string, DrawingAction> = { ...current.actions }
        const nextStrokePoints: Record<string, StrokePoint[]> = { ...current.strokePoints }
        for (const aid of removedActionIds) {
          delete nextActions[aid]
          delete nextStrokePoints[aid]
        }

        const nextKeyframes = current.keyframes.filter(
          (kf) => !(kf.targetType === 'layer' && kf.targetId === target.id)
        )

        return {
          ok: true,
          project: {
            ...current,
            layerOrder: current.layerOrder.filter((id) => id !== target.id),
            layers: nextLayers,
            cels: nextCels,
            actions: nextActions,
            strokePoints: nextStrokePoints,
            keyframes: nextKeyframes,
            updatedAt: now
          }
        }
      }

      case 'layer.rename': {
        const target = current.layers[command.payload.layerId]
        if (!target) {
          return { ok: false, error: `Layer "${command.payload.layerId}" not found` }
        }
        if (target.locked) {
          return { ok: false, error: `Layer "${target.name}" is locked` }
        }
        return {
          ok: true,
          project: {
            ...current,
            layers: {
              ...current.layers,
              [target.id]: { ...target, name: command.payload.name }
            },
            updatedAt: now
          }
        }
      }

      case 'layer.reorder': {
        const { layerId, toIndex } = command.payload
        const fromIndex = current.layerOrder.indexOf(layerId)
        if (fromIndex === -1) {
          return { ok: false, error: `Layer "${layerId}" not found` }
        }
        if (toIndex >= current.layerOrder.length) {
          return { ok: false, error: `Target index ${toIndex} is out of bounds` }
        }
        const nextOrder = [...current.layerOrder]
        nextOrder.splice(fromIndex, 1)
        nextOrder.splice(toIndex, 0, layerId)
        return {
          ok: true,
          project: {
            ...current,
            layerOrder: nextOrder,
            updatedAt: now
          }
        }
      }

      case 'layer.update': {
        const target = current.layers[command.payload.layerId]
        if (!target) {
          return { ok: false, error: `Layer "${command.payload.layerId}" not found` }
        }
        if (target.locked && command.payload.locked !== false) {
          return { ok: false, error: `Layer "${target.name}" is locked` }
        }
        const updatedLayer: Layer = {
          ...target,
          visible: command.payload.visible ?? target.visible,
          locked: command.payload.locked ?? target.locked,
          clipped: command.payload.clipped ?? target.clipped,
          opacity: command.payload.opacity ?? target.opacity,
          blendMode: command.payload.blendMode ?? target.blendMode,
          startFrame: command.payload.startFrame ?? target.startFrame,
          duration: command.payload.duration ?? target.duration,
          transform: command.payload.transform
            ? { ...target.transform, ...command.payload.transform }
            : target.transform
        }
        return {
          ok: true,
          project: {
            ...current,
            layers: {
              ...current.layers,
              [target.id]: updatedLayer
            },
            updatedAt: now
          }
        }
      }

      case 'layer.duplicate': {
        const source = current.layers[command.payload.layerId]
        if (!source) {
          return { ok: false, error: `Layer "${command.payload.layerId}" not found` }
        }
        const newLayerId = command.payload.newLayerId ?? newId()
        if (current.layers[newLayerId]) {
          return { ok: false, error: `Layer "${newLayerId}" already exists` }
        }

        const duplicated: Layer = {
          ...source,
          id: newLayerId,
          name: `${source.name} copy`,
          locked: false,
          rigId: null,
          transform: { ...source.transform }
        }

        const nextOrder = [...current.layerOrder]
        const idx = nextOrder.indexOf(source.id)
        nextOrder.splice(idx + 1, 0, newLayerId)

        const nextCels: Record<string, Cel> = { ...current.cels }
        const nextActions: Record<string, DrawingAction> = { ...current.actions }
        const nextStrokePoints: Record<string, StrokePoint[]> = { ...current.strokePoints }

        for (const cel of Object.values(current.cels)) {
          if (cel.layerId !== source.id) continue
          const newCelId = newId()
          const newActionIds: string[] = []
          for (const aid of cel.actionIds) {
            const act = current.actions[aid]
            if (!act) continue
            const newActId = newId()
            newActionIds.push(newActId)
            nextActions[newActId] = { ...act, id: newActId, transform: { ...act.transform } }
            const pts = current.strokePoints[aid]
            if (pts) {
              nextStrokePoints[newActId] = pts.map((p) => ({ ...p }))
            }
          }
          nextCels[newCelId] = {
            ...cel,
            id: newCelId,
            layerId: newLayerId,
            actionIds: newActionIds
          }
        }

        return {
          ok: true,
          project: {
            ...current,
            layerOrder: nextOrder,
            layers: { ...current.layers, [newLayerId]: duplicated },
            cels: nextCels,
            actions: nextActions,
            strokePoints: nextStrokePoints,
            updatedAt: now
          }
        }
      }

      case 'layer.merge': {
        const { sourceLayerId, targetLayerId } = command.payload
        if (sourceLayerId === targetLayerId) {
          return { ok: false, error: 'Cannot merge a layer into itself' }
        }
        const source = current.layers[sourceLayerId]
        const target = current.layers[targetLayerId]
        if (!source || !target) {
          return { ok: false, error: 'Source or target layer not found' }
        }
        if (source.type !== 'drawing' || target.type !== 'drawing') {
          return { ok: false, error: 'Only drawing layers can be merged together' }
        }
        if (source.locked || target.locked) {
          return { ok: false, error: 'Unlock both layers before merging' }
        }

        const nextCels: Record<string, Cel> = { ...current.cels }
        const targetCels = Object.values(nextCels).filter((c) => c.layerId === targetLayerId)
        const sourceCels = Object.values(nextCels).filter((c) => c.layerId === sourceLayerId)

        let primaryTargetCel = targetCels[0]
        if (!primaryTargetCel) {
          const cid = newId()
          primaryTargetCel = {
            id: cid,
            layerId: targetLayerId,
            startFrame: 1,
            holdFrames: 1,
            actionIds: []
          }
          nextCels[cid] = primaryTargetCel
        }

        const mergedActionIds = [...primaryTargetCel.actionIds]
        for (const sc of sourceCels) {
          mergedActionIds.push(...sc.actionIds)
          delete nextCels[sc.id]
        }
        nextCels[primaryTargetCel.id] = {
          ...primaryTargetCel,
          actionIds: mergedActionIds
        }

        const nextLayers = { ...current.layers }
        delete nextLayers[sourceLayerId]

        return {
          ok: true,
          project: {
            ...current,
            layerOrder: current.layerOrder.filter((id) => id !== sourceLayerId),
            layers: nextLayers,
            cels: nextCels,
            updatedAt: now
          }
        }
      }

      case 'layer.group': {
        const groupId = command.payload.groupId ?? newId()
        if (current.layers[groupId]) {
          return { ok: false, error: `Layer "${groupId}" already exists` }
        }
        for (const lid of command.payload.layerIds) {
          if (!current.layers[lid]) {
            return { ok: false, error: `Layer "${lid}" not found` }
          }
        }

        const groupLayer: Layer = {
          id: groupId,
          name: command.payload.name,
          type: 'group',
          parentId: null,
          visible: true,
          locked: false,
          clipped: false,
          opacity: 1,
          blendMode: 'normal',
          startFrame: 1,
          duration: current.durationFrames,
          transform: { ...DEFAULT_TRANSFORM },
          assetId: null,
          rigId: null
        }

        const firstIndex = Math.min(
          ...command.payload.layerIds.map((lid) => current.layerOrder.indexOf(lid))
        )
        const nextOrder = [...current.layerOrder]
        nextOrder.splice(Math.max(0, firstIndex), 0, groupId)

        const nextLayers: Record<string, Layer> = { ...current.layers, [groupId]: groupLayer }
        for (const lid of command.payload.layerIds) {
          nextLayers[lid] = { ...nextLayers[lid]!, parentId: groupId }
        }

        return {
          ok: true,
          project: {
            ...current,
            layerOrder: nextOrder,
            layers: nextLayers,
            updatedAt: now
          }
        }
      }

      case 'project.update': {
        return {
          ok: true,
          project: {
            ...current,
            name: command.payload.name ?? current.name,
            fps: command.payload.fps ?? current.fps,
            background:
              command.payload.background === undefined
                ? current.background
                : command.payload.background,
            durationFrames: command.payload.durationFrames ?? current.durationFrames,
            updatedAt: now
          }
        }
      }

      case 'stroke.add':
      case 'stroke.erase':
      case 'stroke.smudge': {
        const cel = current.cels[command.payload.celId]
        if (!cel) {
          return { ok: false, error: `Cel "${command.payload.celId}" not found` }
        }
        const layer = current.layers[cel.layerId]
        if (!layer) {
          return { ok: false, error: `Layer "${cel.layerId}" not found` }
        }
        if (layer.type !== 'drawing') {
          return { ok: false, error: `Cannot draw on non-drawing layer "${layer.name}"` }
        }
        if (layer.locked || !layer.visible) {
          return { ok: false, error: 'Unlock or show this layer to draw' }
        }

        const actionId = command.payload.actionId ?? newId()
        if (current.actions[actionId]) {
          return { ok: false, error: `Action "${actionId}" already exists` }
        }

        const actionType =
          command.type === 'stroke.erase'
            ? 'erase'
            : command.type === 'stroke.smudge'
              ? 'smudge'
              : 'stroke'
        const actionColor =
          command.type === 'stroke.add' ? command.payload.color : '#000000'

        const action: DrawingAction = {
          id: actionId,
          type: actionType,
          brushId: command.payload.brushId,
          color: actionColor,
          size: command.payload.size,
          opacity: command.payload.opacity,
          seed: command.payload.seed ?? Math.floor(Math.random() * 2_147_483_647),
          transform: { ...DEFAULT_TRANSFORM },
          source: command.source ?? 'user',
          pointOffset: 0,
          pointCount: command.payload.points.length
        }

        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: {
                ...cel,
                actionIds: [...cel.actionIds, actionId]
              }
            },
            actions: {
              ...current.actions,
              [actionId]: action
            },
            strokePoints: {
              ...current.strokePoints,
              [actionId]: command.payload.points
            },
            updatedAt: now
          }
        }
      }

      case 'stroke.remove': {
        const cel = current.cels[command.payload.celId]
        if (!cel) {
          return { ok: false, error: `Cel "${command.payload.celId}" not found` }
        }
        const layer = current.layers[cel.layerId]
        if (!layer) {
          return { ok: false, error: `Layer "${cel.layerId}" not found` }
        }
        if (layer.locked || !layer.visible) {
          return { ok: false, error: 'Unlock or show this layer to draw' }
        }
        const { actionId } = command.payload
        if (!cel.actionIds.includes(actionId)) {
          return { ok: false, error: `Action "${actionId}" not found in cel` }
        }

        const nextActions = { ...current.actions }
        delete nextActions[actionId]
        const nextStrokePoints = { ...current.strokePoints }
        delete nextStrokePoints[actionId]

        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: {
                ...cel,
                actionIds: cel.actionIds.filter((id) => id !== actionId)
              }
            },
            actions: nextActions,
            strokePoints: nextStrokePoints,
            updatedAt: now
          }
        }
      }

      case 'fill.add': {
        const cel = current.cels[command.payload.celId]
        if (!cel) {
          return { ok: false, error: `Cel "${command.payload.celId}" not found` }
        }
        const layer = current.layers[cel.layerId]
        if (!layer || layer.type !== 'drawing') {
          return { ok: false, error: 'Fill requires an active drawing layer' }
        }
        if (layer.locked || !layer.visible) {
          return { ok: false, error: 'Unlock or show this layer to draw' }
        }

        const actionId = command.payload.actionId ?? newId()
        const action: DrawingAction = {
          id: actionId,
          type: 'fill',
          color: command.payload.color,
          size: 1,
          opacity: command.payload.opacity,
          seed: 0,
          transform: { ...DEFAULT_TRANSFORM },
          source: command.source ?? 'user',
          pointOffset: 0,
          pointCount: 0,
          fill: {
            x: command.payload.x,
            y: command.payload.y,
            tolerance: command.payload.tolerance,
            gapSize: command.payload.gapSize
          }
        }

        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: { ...cel, actionIds: [...cel.actionIds, actionId] }
            },
            actions: { ...current.actions, [actionId]: action },
            updatedAt: now
          }
        }
      }

      case 'selection.transform':
      case 'selection.delete': {
        const cel = current.cels[command.payload.celId]
        if (!cel) {
          return { ok: false, error: `Cel "${command.payload.celId}" not found` }
        }
        const layer = current.layers[cel.layerId]
        if (!layer || layer.type !== 'drawing') {
          return { ok: false, error: 'Selection requires an active drawing layer' }
        }
        if (layer.locked || !layer.visible) {
          return { ok: false, error: 'Unlock or show this layer to draw' }
        }

        const nextActions = { ...current.actions }
        const nextStrokePoints = { ...current.strokePoints }
        const nextActionIds: string[] = []
        let changed = false

        // Compute shared pivot across all selected points for uniform scale/rotate/flip
        const selectedPoints: StrokePoint[] = []
        for (const aid of cel.actionIds) {
          const act = current.actions[aid]
          const pts = current.strokePoints[aid]
          if (!act || !pts || act.type !== 'stroke') continue
          const split = splitStrokeBySelection(pts, command.payload.shape)
          for (const seg of split.insideSegments) {
            selectedPoints.push(...seg)
          }
        }

        if (selectedPoints.length === 0) {
          return { ok: false, error: 'Selection is empty' }
        }

        let sumX = 0
        let sumY = 0
        for (const p of selectedPoints) {
          sumX += p.x
          sumY += p.y
        }
        const pivotX = sumX / selectedPoints.length
        const pivotY = sumY / selectedPoints.length

        for (const aid of cel.actionIds) {
          const act = current.actions[aid]
          const pts = current.strokePoints[aid]
          if (!act || !pts || act.type !== 'stroke') {
            nextActionIds.push(aid)
            continue
          }

          const split = splitStrokeBySelection(pts, command.payload.shape)
          if (split.insideSegments.length === 0) {
            nextActionIds.push(aid)
            continue
          }

          changed = true
          delete nextActions[aid]
          delete nextStrokePoints[aid]

          for (const outSeg of split.outsideSegments) {
            const newIdVal = newId()
            nextActions[newIdVal] = { ...act, id: newIdVal, pointCount: outSeg.length }
            nextStrokePoints[newIdVal] = outSeg
            nextActionIds.push(newIdVal)
          }

          if (command.type === 'selection.transform') {
            for (const inSeg of split.insideSegments) {
              const transformed = transformStrokePoints(inSeg, {
                dx: command.payload.dx,
                dy: command.payload.dy,
                scaleX: command.payload.scaleX,
                scaleY: command.payload.scaleY,
                rotationDeg: command.payload.rotationDeg,
                flipX: command.payload.flipX,
                flipY: command.payload.flipY,
                pivotX,
                pivotY
              })
              const newIdVal = newId()
              nextActions[newIdVal] = { ...act, id: newIdVal, pointCount: transformed.length }
              nextStrokePoints[newIdVal] = transformed
              nextActionIds.push(newIdVal)
            }
          }
        }

        if (!changed) {
          return { ok: false, error: 'Selection is empty' }
        }

        return {
          ok: true,
          project: {
            ...current,
            cels: { ...current.cels, [cel.id]: { ...cel, actionIds: nextActionIds } },
            actions: nextActions,
            strokePoints: nextStrokePoints,
            updatedAt: now
          }
        }
      }

      case 'selection.paste': {
        const cel = current.cels[command.payload.celId]
        if (!cel) {
          return { ok: false, error: `Cel "${command.payload.celId}" not found` }
        }
        const layer = current.layers[cel.layerId]
        if (!layer || layer.type !== 'drawing') {
          return { ok: false, error: 'Paste requires an active drawing layer' }
        }
        if (layer.locked || !layer.visible) {
          return { ok: false, error: 'Unlock or show this layer to draw' }
        }

        const nextActions = { ...current.actions }
        const nextStrokePoints = { ...current.strokePoints }
        const pastedIds: string[] = []

        for (const s of command.payload.strokes) {
          const id = newId()
          const pts = transformStrokePoints(s.points, {
            dx: command.payload.dx,
            dy: command.payload.dy
          })
          nextActions[id] = {
            id,
            type: 'stroke',
            brushId: s.brushId,
            color: s.color,
            size: s.size,
            opacity: s.opacity,
            seed: Math.floor(Math.random() * 2_147_483_647),
            transform: { ...DEFAULT_TRANSFORM },
            source: command.source ?? 'user',
            pointOffset: 0,
            pointCount: pts.length
          }
          nextStrokePoints[id] = pts
          pastedIds.push(id)
        }

        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: { ...cel, actionIds: [...cel.actionIds, ...pastedIds] }
            },
            actions: nextActions,
            strokePoints: nextStrokePoints,
            updatedAt: now
          }
        }
      }

      case 'asset.import': {
        const { asset } = command.payload
        const layerId = command.payload.layerId ?? newId()
        if (current.layers[layerId]) {
          return { ok: false, error: `Layer "${layerId}" already exists` }
        }

        const isTimed = asset.kind === 'video' || asset.kind === 'audio'
        const newLayer: Layer = {
          id: layerId,
          name: asset.originalName.slice(0, 120),
          type: asset.kind,
          parentId: null,
          visible: true,
          locked: false,
          clipped: false,
          opacity: 1,
          blendMode: 'normal',
          startFrame: 1,
          duration: current.durationFrames,
          transform: { ...DEFAULT_TRANSFORM },
          assetId: asset.id,
          rigId: null,
          mediaSettings: isTimed
            ? {
                trimIn: 0,
                trimOut: asset.seconds ?? 0,
                speed: 1,
                volume: 1,
                fadeIn: 0,
                fadeOut: 0
              }
            : undefined
        }

        return {
          ok: true,
          project: {
            ...current,
            layerOrder: [...current.layerOrder, layerId],
            layers: { ...current.layers, [layerId]: newLayer },
            assets: { ...current.assets, [asset.id]: asset },
            updatedAt: now
          }
        }
      }

      case 'cel.add': {
        const layer = current.layers[command.payload.layerId]
        if (!layer) {
          return { ok: false, error: `Layer "${command.payload.layerId}" not found` }
        }
        if (layer.type !== 'drawing') {
          return { ok: false, error: 'Only drawing layers can have cels' }
        }
        if (layer.locked) {
          return { ok: false, error: `Layer "${layer.name}" is locked` }
        }

        const celId = command.payload.celId ?? newId()
        const { startFrame, holdFrames } = command.payload
        const endFrame = startFrame + holdFrames - 1

        for (const existing of Object.values(current.cels)) {
          if (existing.layerId !== layer.id) continue
          const exEnd = existing.startFrame + existing.holdFrames - 1
          if (startFrame <= exEnd && endFrame >= existing.startFrame) {
            return { ok: false, error: `Frame ${startFrame} overlaps an existing cel` }
          }
        }

        const newCel: Cel = {
          id: celId,
          layerId: layer.id,
          startFrame,
          holdFrames,
          actionIds: []
        }

        const nextDuration = Math.max(current.durationFrames, endFrame)
        const nextLayerDuration = Math.max(layer.duration, endFrame - layer.startFrame + 1)

        return {
          ok: true,
          project: {
            ...current,
            durationFrames: nextDuration,
            layers: {
              ...current.layers,
              [layer.id]: { ...layer, duration: nextLayerDuration }
            },
            cels: { ...current.cels, [celId]: newCel },
            updatedAt: now
          }
        }
      }

      case 'cel.copy': {
        const sourceCel = current.cels[command.payload.sourceCelId]
        if (!sourceCel) {
          return { ok: false, error: `Source cel "${command.payload.sourceCelId}" not found` }
        }
        const layer = current.layers[sourceCel.layerId]
        if (!layer || layer.locked) {
          return { ok: false, error: 'Target layer is missing or locked' }
        }

        const newCelId = command.payload.newCelId ?? newId()
        const startFrame = command.payload.targetStartFrame
        const holdFrames = sourceCel.holdFrames
        const endFrame = startFrame + holdFrames - 1

        for (const existing of Object.values(current.cels)) {
          if (existing.layerId !== sourceCel.layerId) continue
          const exEnd = existing.startFrame + existing.holdFrames - 1
          if (startFrame <= exEnd && endFrame >= existing.startFrame) {
            return { ok: false, error: `Frame ${startFrame} overlaps an existing cel` }
          }
        }

        const nextActions = { ...current.actions }
        const nextStrokePoints = { ...current.strokePoints }
        const copiedActionIds: string[] = []

        for (const aid of sourceCel.actionIds) {
          const act = current.actions[aid]
          if (!act) continue
          const newAid = newId()
          copiedActionIds.push(newAid)
          nextActions[newAid] = { ...act, id: newAid, transform: { ...act.transform } }
          const pts = current.strokePoints[aid]
          if (pts) {
            nextStrokePoints[newAid] = pts.map((p) => ({ ...p }))
          }
        }

        const copiedCel: Cel = {
          id: newCelId,
          layerId: sourceCel.layerId,
          startFrame,
          holdFrames,
          actionIds: copiedActionIds
        }

        return {
          ok: true,
          project: {
            ...current,
            durationFrames: Math.max(current.durationFrames, endFrame),
            layers: {
              ...current.layers,
              [layer.id]: {
                ...layer,
                duration: Math.max(layer.duration, endFrame - layer.startFrame + 1)
              }
            },
            cels: { ...current.cels, [newCelId]: copiedCel },
            actions: nextActions,
            strokePoints: nextStrokePoints,
            updatedAt: now
          }
        }
      }

      case 'cel.delete': {
        const target = current.cels[command.payload.celId]
        if (!target) {
          return { ok: false, error: `Cel "${command.payload.celId}" not found` }
        }
        const layer = current.layers[target.layerId]
        if (!layer || layer.locked) {
          return { ok: false, error: 'Layer is locked' }
        }
        const layerCels = Object.values(current.cels).filter((c) => c.layerId === target.layerId)
        if (layerCels.length <= 1) {
          return { ok: false, error: 'Cannot delete the last cel on a drawing layer' }
        }

        const nextCels = { ...current.cels }
        delete nextCels[target.id]
        const nextActions = { ...current.actions }
        const nextStrokePoints = { ...current.strokePoints }
        for (const aid of target.actionIds) {
          delete nextActions[aid]
          delete nextStrokePoints[aid]
        }

        return {
          ok: true,
          project: {
            ...current,
            cels: nextCels,
            actions: nextActions,
            strokePoints: nextStrokePoints,
            updatedAt: now
          }
        }
      }

      case 'cel.hold': {
        const target = current.cels[command.payload.celId]
        if (!target) {
          return { ok: false, error: `Cel "${command.payload.celId}" not found` }
        }
        const layer = current.layers[target.layerId]
        if (!layer || layer.locked) {
          return { ok: false, error: 'Layer is locked' }
        }
        const newHold = command.payload.holdFrames
        const newEnd = target.startFrame + newHold - 1

        for (const existing of Object.values(current.cels)) {
          if (existing.layerId !== target.layerId || existing.id === target.id) continue
          const exEnd = existing.startFrame + existing.holdFrames - 1
          if (target.startFrame <= exEnd && newEnd >= existing.startFrame) {
            return { ok: false, error: 'Hold duration overlaps the next cel' }
          }
        }

        return {
          ok: true,
          project: {
            ...current,
            durationFrames: Math.max(current.durationFrames, newEnd),
            cels: {
              ...current.cels,
              [target.id]: { ...target, holdFrames: newHold }
            },
            updatedAt: now
          }
        }
      }

      case 'audio.trim': {
        const layer = current.layers[command.payload.layerId]
        if (!layer || (layer.type !== 'audio' && layer.type !== 'video')) {
          return { ok: false, error: 'Layer is not an audio or video layer' }
        }
        if (layer.locked) {
          return { ok: false, error: `Layer "${layer.name}" is locked` }
        }
        if (command.payload.trimOut < command.payload.trimIn) {
          return { ok: false, error: 'trimOut must be >= trimIn' }
        }
        const currentMedia = layer.mediaSettings ?? {
          trimIn: 0,
          trimOut: 0,
          speed: 1,
          volume: 1,
          fadeIn: 0,
          fadeOut: 0
        }
        return {
          ok: true,
          project: {
            ...current,
            layers: {
              ...current.layers,
              [layer.id]: {
                ...layer,
                mediaSettings: {
                  ...currentMedia,
                  trimIn: command.payload.trimIn,
                  trimOut: command.payload.trimOut
                }
              }
            },
            updatedAt: now
          }
        }
      }

      case 'audio.split': {
        const layer = current.layers[command.payload.layerId]
        if (!layer || (layer.type !== 'audio' && layer.type !== 'video')) {
          return { ok: false, error: 'Layer is not an audio or video layer' }
        }
        if (layer.locked) {
          return { ok: false, error: `Layer "${layer.name}" is locked` }
        }
        const { splitFrame } = command.payload
        const layerEnd = layer.startFrame + layer.duration - 1
        if (splitFrame <= layer.startFrame || splitFrame > layerEnd) {
          return { ok: false, error: 'Split frame must be inside the layer range' }
        }

        const leftDuration = splitFrame - layer.startFrame
        const rightDuration = layer.duration - leftDuration
        const splitOffsetSec = leftDuration / current.fps

        const currentMedia = layer.mediaSettings ?? {
          trimIn: 0,
          trimOut: 0,
          speed: 1,
          volume: 1,
          fadeIn: 0,
          fadeOut: 0
        }

        const newLayerId = command.payload.newLayerId ?? newId()
        const rightLayer: Layer = {
          ...layer,
          id: newLayerId,
          name: `${layer.name} (part 2)`,
          startFrame: splitFrame,
          duration: rightDuration,
          transform: { ...layer.transform },
          mediaSettings: {
            ...currentMedia,
            trimIn: currentMedia.trimIn + splitOffsetSec
          }
        }

        const leftLayer: Layer = {
          ...layer,
          duration: leftDuration,
          mediaSettings: {
            ...currentMedia,
            trimOut: currentMedia.trimIn + splitOffsetSec
          }
        }

        const nextOrder = [...current.layerOrder]
        const idx = nextOrder.indexOf(layer.id)
        nextOrder.splice(idx + 1, 0, newLayerId)

        return {
          ok: true,
          project: {
            ...current,
            layerOrder: nextOrder,
            layers: {
              ...current.layers,
              [layer.id]: leftLayer,
              [newLayerId]: rightLayer
            },
            updatedAt: now
          }
        }
      }

      case 'audio.volume': {
        const layer = current.layers[command.payload.layerId]
        if (!layer || (layer.type !== 'audio' && layer.type !== 'video')) {
          return { ok: false, error: 'Layer is not an audio or video layer' }
        }
        if (layer.locked) {
          return { ok: false, error: `Layer "${layer.name}" is locked` }
        }
        const currentMedia = layer.mediaSettings ?? {
          trimIn: 0,
          trimOut: 0,
          speed: 1,
          volume: 1,
          fadeIn: 0,
          fadeOut: 0
        }
        return {
          ok: true,
          project: {
            ...current,
            layers: {
              ...current.layers,
              [layer.id]: {
                ...layer,
                mediaSettings: { ...currentMedia, volume: command.payload.volume }
              }
            },
            updatedAt: now
          }
        }
      }

      case 'audio.fade': {
        const layer = current.layers[command.payload.layerId]
        if (!layer || (layer.type !== 'audio' && layer.type !== 'video')) {
          return { ok: false, error: 'Layer is not an audio or video layer' }
        }
        if (layer.locked) {
          return { ok: false, error: `Layer "${layer.name}" is locked` }
        }
        const currentMedia = layer.mediaSettings ?? {
          trimIn: 0,
          trimOut: 0,
          speed: 1,
          volume: 1,
          fadeIn: 0,
          fadeOut: 0
        }
        return {
          ok: true,
          project: {
            ...current,
            layers: {
              ...current.layers,
              [layer.id]: {
                ...layer,
                mediaSettings: {
                  ...currentMedia,
                  fadeIn: command.payload.fadeIn,
                  fadeOut: command.payload.fadeOut
                }
              }
            },
            updatedAt: now
          }
        }
      }

      case 'keyframe.set': {
        const { targetType, targetId, property, frame, value, easing } = command.payload
        if (targetType === 'layer' && !current.layers[targetId]) {
          return { ok: false, error: `Layer "${targetId}" not found` }
        }
        if (targetType === 'camera' && current.camera.id !== targetId) {
          return { ok: false, error: `Camera "${targetId}" not found` }
        }
        const filtered = current.keyframes.filter(
          (k) =>
            !(
              k.targetType === targetType &&
              k.targetId === targetId &&
              k.property === property &&
              k.frame === frame
            )
        )
        const nextKeyframes = [
          ...filtered,
          { targetType, targetId, property, frame, value, easing }
        ]
        return {
          ok: true,
          project: {
            ...current,
            durationFrames: Math.max(current.durationFrames, frame),
            keyframes: nextKeyframes,
            updatedAt: now
          }
        }
      }

      case 'keyframe.delete': {
        const { targetType, targetId, property, frame } = command.payload
        const nextKeyframes = current.keyframes.filter(
          (k) =>
            !(
              k.targetType === targetType &&
              k.targetId === targetId &&
              k.property === property &&
              k.frame === frame
            )
        )
        if (nextKeyframes.length === current.keyframes.length) {
          return { ok: false, error: 'Keyframe not found' }
        }
        return {
          ok: true,
          project: {
            ...current,
            keyframes: nextKeyframes,
            updatedAt: now
          }
        }
      }

      case 'rig.addBone': {
        const layer = current.layers[command.payload.layerId]
        if (!layer) {
          return { ok: false, error: `Layer "${command.payload.layerId}" not found` }
        }
        if (layer.type !== 'drawing') {
          return { ok: false, error: 'Imported images and video cannot be rigged in v1' }
        }
        if (layer.locked) {
          return { ok: false, error: `Layer "${layer.name}" is locked` }
        }

        const rigId = layer.rigId ?? newId()
        const existingRig: Rig = current.rigs[rigId] ?? {
          id: rigId,
          layerId: layer.id,
          bones: []
        }

        const boneId = command.payload.boneId ?? newId()
        if (wouldCreateBoneCycle(existingRig.bones, boneId, command.payload.parentId)) {
          return { ok: false, error: 'Loops in the bone chain are blocked' }
        }

        const newBone: Bone = {
          id: boneId,
          parentId: command.payload.parentId,
          name: command.payload.name,
          x: command.payload.x,
          y: command.payload.y,
          length: command.payload.length,
          angle: command.payload.angle
        }

        return {
          ok: true,
          project: {
            ...current,
            layers: {
              ...current.layers,
              [layer.id]: { ...layer, rigId }
            },
            rigs: {
              ...current.rigs,
              [rigId]: { ...existingRig, bones: [...existingRig.bones, newBone] }
            },
            updatedAt: now
          }
        }
      }

      case 'rig.deleteBone': {
        const layer = current.layers[command.payload.layerId]
        if (!layer || !layer.rigId) {
          return { ok: false, error: 'Layer has no rig' }
        }
        const rig = current.rigs[layer.rigId]
        if (!rig) {
          return { ok: false, error: 'Rig not found' }
        }
        const boneId = command.payload.boneId
        const nextBones = rig.bones
          .filter((b) => b.id !== boneId)
          .map((b) => (b.parentId === boneId ? { ...b, parentId: null } : b))

        const nextWeights: Weight[] = (current.weights[rig.id] ?? [])
          .map((w) => {
            const kept: Array<{ bid: string; val: number }> = []
            for (let i = 0; i < w.boneIds.length; i++) {
              if (w.boneIds[i] !== boneId) {
                kept.push({ bid: w.boneIds[i]!, val: w.values[i] ?? 0 })
              }
            }
            if (kept.length === 0) return null
            const sum = kept.reduce((a, b) => a + b.val, 0) || 1
            return {
              ...w,
              boneIds: kept.map((k) => k.bid),
              values: kept.map((k) => k.val / sum)
            }
          })
          .filter((w): w is Weight => w !== null)

        return {
          ok: true,
          project: {
            ...current,
            rigs: { ...current.rigs, [rig.id]: { ...rig, bones: nextBones } },
            weights: { ...current.weights, [rig.id]: nextWeights },
            keyframes: current.keyframes.filter(
              (k) => !(k.targetType === 'bone' && k.targetId === boneId)
            ),
            updatedAt: now
          }
        }
      }

      case 'rig.autoWeights': {
        const layer = current.layers[command.payload.layerId]
        if (!layer || !layer.rigId) {
          return { ok: false, error: 'Layer has no rig' }
        }
        const rig = current.rigs[layer.rigId]
        if (!rig) {
          return { ok: false, error: 'Rig not found' }
        }
        const layerCels = Object.values(current.cels).filter((c) => c.layerId === layer.id)
        const actionPoints: Array<{ actionId: string; points: StrokePoint[] }> = []
        const pathItems: Array<{ actionId: string; path: NonNullable<typeof current.paths[string]> }> = []
        for (const cel of layerCels) {
          for (const aid of cel.actionIds) {
            const pts = current.strokePoints[aid]
            if (pts) actionPoints.push({ actionId: aid, points: pts })
            const pd = current.paths[aid]
            if (pd) pathItems.push({ actionId: aid, path: pd })
          }
        }
        const computed = [
          ...computeAutoWeights(rig, actionPoints, command.payload.maxDistance),
          ...computeAutoPathWeights(rig, pathItems, command.payload.maxDistance)
        ]
        return {
          ok: true,
          project: {
            ...current,
            weights: { ...current.weights, [rig.id]: computed },
            updatedAt: now
          }
        }
      }

      case 'rig.paintWeights': {
        const layer = current.layers[command.payload.layerId]
        if (!layer || !layer.rigId) {
          return { ok: false, error: 'Layer has no rig' }
        }
        const rigId = layer.rigId
        const existing = [...(current.weights[rigId] ?? [])]
        const idx = existing.findIndex(
          (w) =>
            w.actionId === command.payload.actionId &&
            w.pointIndex === command.payload.pointIndex
        )
        const entry: Weight = {
          actionId: command.payload.actionId,
          pointIndex: command.payload.pointIndex,
          boneIds: [command.payload.boneId],
          values: [command.payload.weight]
        }
        if (idx >= 0) existing[idx] = entry
        else existing.push(entry)
        return {
          ok: true,
          project: {
            ...current,
            weights: { ...current.weights, [rigId]: existing },
            updatedAt: now
          }
        }
      }

      case 'rig.pose': {
        const layer = current.layers[command.payload.layerId]
        if (!layer || !layer.rigId) {
          return { ok: false, error: 'Layer has no rig' }
        }
        const rig = current.rigs[layer.rigId]
        if (!rig || !rig.bones.some((b) => b.id === command.payload.boneId)) {
          return { ok: false, error: 'Bone not found in rig' }
        }
        const frame = command.payload.frame ?? 1
        const filtered = current.keyframes.filter(
          (k) =>
            !(
              k.targetType === 'bone' &&
              k.targetId === command.payload.boneId &&
              k.property === 'rotation' &&
              k.frame === frame
            )
        )
        return {
          ok: true,
          project: {
            ...current,
            durationFrames: Math.max(current.durationFrames, frame),
            keyframes: [
              ...filtered,
              {
                targetType: 'bone',
                targetId: command.payload.boneId,
                property: 'rotation',
                frame,
                value: command.payload.angle,
                easing: 'linear'
              }
            ],
            updatedAt: now
          }
        }
      }

      case 'path.add': {
        const cel = current.cels[command.payload.celId]
        if (!cel) return { ok: false, error: `Cel "${command.payload.celId}" not found` }
        const layer = current.layers[cel.layerId]
        if (!layer || layer.type !== 'drawing') {
          return { ok: false, error: 'Path requires an active drawing layer' }
        }
        if (layer.locked || !layer.visible) {
          return { ok: false, error: 'Unlock or show this layer to draw' }
        }
        const actionId = command.payload.actionId ?? newId()
        const style = command.payload.path.stroke
        const action: DrawingAction = {
          id: actionId,
          type: 'path',
          brushId: style?.brushId ?? 'pen-gel',
          color: style?.color ?? command.payload.path.fill ?? '#1E1E22',
          size: style?.size ?? 4,
          opacity: style?.opacity ?? 1,
          seed: style?.seed ?? 1,
          transform: { ...DEFAULT_TRANSFORM },
          source: command.source ?? 'user',
          pointOffset: 0,
          pointCount: 0
        }
        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: { ...cel, actionIds: [...cel.actionIds, actionId] }
            },
            actions: { ...current.actions, [actionId]: action },
            paths: { ...current.paths, [actionId]: command.payload.path },
            updatedAt: now
          }
        }
      }

      case 'path.update': {
        const existing = current.paths[command.payload.actionId]
        if (!existing) {
          return { ok: false, error: `Path "${command.payload.actionId}" not found` }
        }
        return {
          ok: true,
          project: {
            ...current,
            paths: { ...current.paths, [command.payload.actionId]: command.payload.path },
            updatedAt: now
          }
        }
      }

      case 'path.delete': {
        const cel = current.cels[command.payload.celId]
        if (!cel || !cel.actionIds.includes(command.payload.actionId)) {
          return { ok: false, error: 'Path not found in cel' }
        }
        const nextActions = { ...current.actions }
        delete nextActions[command.payload.actionId]
        const nextPaths = { ...current.paths }
        delete nextPaths[command.payload.actionId]
        const nextRegionFills = { ...current.regionFills }
        for (const [rfId, rf] of Object.entries(nextRegionFills)) {
          if (rf.pathIds.includes(command.payload.actionId)) {
            delete nextRegionFills[rfId]
          }
        }
        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: {
                ...cel,
                actionIds: cel.actionIds.filter((id) => id !== command.payload.actionId)
              }
            },
            actions: nextActions,
            paths: nextPaths,
            regionFills: nextRegionFills,
            updatedAt: now
          }
        }
      }

      case 'text.add': {
        const cel = current.cels[command.payload.celId]
        if (!cel) return { ok: false, error: `Cel "${command.payload.celId}" not found` }
        const layer = current.layers[cel.layerId]
        if (!layer || layer.type !== 'drawing') {
          return { ok: false, error: 'Text requires an active drawing layer' }
        }
        if (layer.locked || !layer.visible) {
          return { ok: false, error: 'Unlock or show this layer to draw' }
        }
        const actionId = command.payload.actionId ?? newId()
        const action: DrawingAction = {
          id: actionId,
          type: 'text',
          color: command.payload.text.color,
          size: command.payload.text.size,
          opacity: 1,
          seed: 0,
          transform: { ...DEFAULT_TRANSFORM },
          source: command.source ?? 'user',
          pointOffset: 0,
          pointCount: 0
        }
        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: { ...cel, actionIds: [...cel.actionIds, actionId] }
            },
            actions: { ...current.actions, [actionId]: action },
            texts: { ...current.texts, [actionId]: command.payload.text },
            updatedAt: now
          }
        }
      }

      case 'text.update': {
        if (!current.texts[command.payload.actionId]) {
          return { ok: false, error: `Text "${command.payload.actionId}" not found` }
        }
        return {
          ok: true,
          project: {
            ...current,
            texts: { ...current.texts, [command.payload.actionId]: command.payload.text },
            updatedAt: now
          }
        }
      }

      case 'text.delete': {
        const cel = current.cels[command.payload.celId]
        if (!cel || !cel.actionIds.includes(command.payload.actionId)) {
          return { ok: false, error: 'Text not found in cel' }
        }
        const nextActions = { ...current.actions }
        delete nextActions[command.payload.actionId]
        const nextTexts = { ...current.texts }
        delete nextTexts[command.payload.actionId]
        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: {
                ...cel,
                actionIds: cel.actionIds.filter((id) => id !== command.payload.actionId)
              }
            },
            actions: nextActions,
            texts: nextTexts,
            updatedAt: now
          }
        }
      }

      case 'path.transform': {
        const ids = command.payload.actionIds ?? (command.payload.actionId ? [command.payload.actionId] : [])
        if (ids.length === 0) return { ok: false, error: 'No path specified' }
        const validPaths = ids.map((id) => ({ id, path: current.paths[id] })).filter((x) => Boolean(x.path))
        if (validPaths.length === 0) return { ok: false, error: 'Path not found' }

        const nextPaths = { ...current.paths }
        if (command.payload.pivotX !== undefined && command.payload.pivotY !== undefined) {
          for (const item of validPaths) {
            if (item.path!.locked) continue
            nextPaths[item.id] = transformPathData(item.path!, {
              dx: command.payload.dx,
              dy: command.payload.dy,
              scaleX: command.payload.scaleX,
              scaleY: command.payload.scaleY,
              rotationDeg: command.payload.rotationDeg,
              flipX: command.payload.flipX,
              flipY: command.payload.flipY,
              pivotX: command.payload.pivotX,
              pivotY: command.payload.pivotY,
              scaleStrokeWidth: command.payload.scaleStrokeWidth
            })
          }
        } else {
          // Each ungrouped object or each group transforms around its own center
          const boxGroups = getSelectionBoxGroups(current.paths, ids)
          for (const grpIds of boxGroups) {
            const grpPaths = grpIds.map((id) => current.paths[id]).filter((p): p is NonNullable<typeof p> => Boolean(p))
            const ob = getOrientedPathsBounds(grpPaths)
            for (const gid of grpIds) {
              const p = current.paths[gid]
              if (!p || p.locked) continue
              nextPaths[gid] = transformPathData(p, {
                dx: command.payload.dx,
                dy: command.payload.dy,
                scaleX: command.payload.scaleX,
                scaleY: command.payload.scaleY,
                rotationDeg: command.payload.rotationDeg,
                flipX: command.payload.flipX,
                flipY: command.payload.flipY,
                pivotX: ob.cx,
                pivotY: ob.cy,
                scaleStrokeWidth: command.payload.scaleStrokeWidth
              })
            }
          }
        }
        return {
          ok: true,
          project: {
            ...current,
            paths: nextPaths,
            updatedAt: now
          }
        }
      }

      case 'path.nodeMove': {
        const path = current.paths[command.payload.actionId]
        if (!path) return { ok: false, error: 'Path not found' }
        let found = false
        const nextSubpaths = path.subpaths.map((sp) => ({
          ...sp,
          nodes: sp.nodes.map((n) => {
            if (n.id !== command.payload.nodeId) return n
            found = true
            return {
              ...n,
              x: command.payload.x ?? n.x,
              y: command.payload.y ?? n.y,
              inX: command.payload.inX ?? n.inX,
              inY: command.payload.inY ?? n.inY,
              outX: command.payload.outX ?? n.outX,
              outY: command.payload.outY ?? n.outY
            }
          })
        }))
        if (!found) return { ok: false, error: 'Node not found' }
        return {
          ok: true,
          project: {
            ...current,
            paths: { ...current.paths, [command.payload.actionId]: { ...path, subpaths: nextSubpaths } },
            updatedAt: now
          }
        }
      }

      case 'path.nodeInsert': {
        const path = current.paths[command.payload.actionId]
        if (!path) return { ok: false, error: 'Path not found' }
        const sp = path.subpaths[command.payload.subpathIndex]
        if (!sp) return { ok: false, error: 'Subpath not found' }
        const updatedSp = insertNodeInSubpath(
          sp,
          command.payload.segmentIndex,
          command.payload.t,
          (command.payload.newNodeId ?? newId()) as `${string}-${string}-${string}-${string}-${string}`
        )
        const nextSubpaths = [...path.subpaths]
        nextSubpaths[command.payload.subpathIndex] = updatedSp
        return {
          ok: true,
          project: {
            ...current,
            paths: { ...current.paths, [command.payload.actionId]: { ...path, subpaths: nextSubpaths } },
            updatedAt: now
          }
        }
      }

      case 'path.nodeDelete': {
        const cel = current.cels[command.payload.celId]
        const path = current.paths[command.payload.actionId]
        if (!cel || !path) return { ok: false, error: 'Path or cel not found' }
        const nextSubpaths = path.subpaths
          .map((sp) => deleteNodeKeepShape(sp, command.payload.nodeId))
          .filter((sp): sp is NonNullable<typeof sp> => sp !== null && sp.nodes.length >= 2)

        // PRD: a path keeps at least two nodes, otherwise it is removed
        if (nextSubpaths.length === 0) {
          const nextActions = { ...current.actions }
          delete nextActions[command.payload.actionId]
          const nextPaths = { ...current.paths }
          delete nextPaths[command.payload.actionId]
          return {
            ok: true,
            project: {
              ...current,
              cels: {
                ...current.cels,
                [cel.id]: {
                  ...cel,
                  actionIds: cel.actionIds.filter((id) => id !== command.payload.actionId)
                }
              },
              actions: nextActions,
              paths: nextPaths,
              updatedAt: now
            }
          }
        }

        return {
          ok: true,
          project: {
            ...current,
            paths: { ...current.paths, [command.payload.actionId]: { ...path, subpaths: nextSubpaths } },
            updatedAt: now
          }
        }
      }

      case 'path.nodeKind': {
        const path = current.paths[command.payload.actionId]
        if (!path) return { ok: false, error: 'Path not found' }
        const nextSubpaths = path.subpaths.map((sp) => ({
          ...sp,
          nodes: sp.nodes.map((n) =>
            n.id === command.payload.nodeId ? setNodeKind(n, command.payload.kind) : n
          )
        }))
        return {
          ok: true,
          project: {
            ...current,
            paths: { ...current.paths, [command.payload.actionId]: { ...path, subpaths: nextSubpaths } },
            updatedAt: now
          }
        }
      }

      case 'path.break': {
        const path = current.paths[command.payload.actionId]
        if (!path) return { ok: false, error: 'Path not found' }
        const nextSubpaths = path.subpaths.flatMap((sp) =>
          breakSubpathAtNode(sp, command.payload.nodeId)
        )
        return {
          ok: true,
          project: {
            ...current,
            paths: { ...current.paths, [command.payload.actionId]: { ...path, subpaths: nextSubpaths } },
            updatedAt: now
          }
        }
      }

      case 'path.join': {
        const cel = current.cels[command.payload.celId]
        const pathA = current.paths[command.payload.actionIdA]
        const pathB = current.paths[command.payload.actionIdB]
        if (!cel || !pathA || !pathB) {
          return { ok: false, error: 'Paths or cel not found' }
        }
        const spA = pathA.subpaths[0]
        const spB = pathB.subpaths[0]
        if (!spA || !spB) return { ok: false, error: 'Empty subpath' }

        const joined = {
          closed: false,
          nodes: [...spA.nodes, ...spB.nodes]
        }
        const nextActions = { ...current.actions }
        delete nextActions[command.payload.actionIdB]
        const nextPaths = {
          ...current.paths,
          [command.payload.actionIdA]: { ...pathA, subpaths: [joined] }
        }
        delete nextPaths[command.payload.actionIdB]

        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: {
                ...cel,
                actionIds: cel.actionIds.filter((id) => id !== command.payload.actionIdB)
              }
            },
            actions: nextActions,
            paths: nextPaths,
            updatedAt: now
          }
        }
      }

      case 'shape.add': {
        const cel = current.cels[command.payload.celId]
        if (!cel) return { ok: false, error: 'Cel not found' }
        const actionId = command.payload.actionId ?? newId()
        const makeId = (): string => newId()
        const stroke = command.payload.stroke
        const fill = command.payload.fill
        const pathData =
          command.payload.shape === 'rectangle'
            ? createRectPath(command.payload.x, command.payload.y, command.payload.width, command.payload.height, stroke, fill, makeId)
            : command.payload.shape === 'ellipse'
              ? createEllipsePath(command.payload.x, command.payload.y, command.payload.width, command.payload.height, stroke, fill, makeId)
              : createPolygonPath(command.payload.x, command.payload.y, command.payload.width, command.payload.height, command.payload.sides, stroke, fill, makeId)
        const action: DrawingAction = {
          id: actionId,
          type: 'path',
          brushId: stroke?.brushId ?? 'pen-gel',
          color: stroke?.color ?? fill ?? '#1E1E22',
          size: stroke?.size ?? 4,
          opacity: stroke?.opacity ?? 1,
          seed: stroke?.seed ?? 1,
          transform: { ...DEFAULT_TRANSFORM },
          source: command.source ?? 'user',
          pointOffset: 0,
          pointCount: 0
        }
        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: { ...cel, actionIds: [...cel.actionIds, actionId] }
            },
            actions: { ...current.actions, [actionId]: action },
            paths: { ...current.paths, [actionId]: pathData },
            updatedAt: now
          }
        }
      }

      case 'path.fromStroke': {
        const cel = current.cels[command.payload.celId]
        const action = current.actions[command.payload.actionId]
        const points = current.strokePoints[command.payload.actionId]
        if (!cel || !action || !points || points.length < 2) {
          return { ok: false, error: 'Stroke not found or too short' }
        }
        const pathData = fitPathFromPoints(
          points,
          {
            brushId: action.brushId ?? 'pen-gel',
            color: action.color,
            size: action.size,
            opacity: action.opacity,
            seed: action.seed,
            ends: 'round'
          },
          () => newId(),
          command.payload.tolerance
        )
        const nextStrokePoints = { ...current.strokePoints }
        delete nextStrokePoints[action.id]
        return {
          ok: true,
          project: {
            ...current,
            actions: {
              ...current.actions,
              [action.id]: { ...action, type: 'path', pointCount: 0 }
            },
            strokePoints: nextStrokePoints,
            paths: { ...current.paths, [action.id]: pathData },
            updatedAt: now
          }
        }
      }

      case 'path.appearance': {
        const path = current.paths[command.payload.actionId]
        const action = current.actions[command.payload.actionId]
        if (!path || !action) return { ok: false, error: 'Path not found' }
        const baseStroke = path.stroke ?? {
          brushId: action.brushId ?? 'pen-gel',
          color: action.color,
          size: action.size,
          opacity: action.opacity,
          seed: action.seed,
          ends: 'round' as const
        }
        const nextStroke = {
          ...baseStroke,
          ...(command.payload.brushId !== undefined ? { brushId: command.payload.brushId } : {}),
          ...(command.payload.color !== undefined ? { color: command.payload.color } : {}),
          ...(command.payload.size !== undefined ? { size: command.payload.size } : {}),
          ...(command.payload.opacity !== undefined ? { opacity: command.payload.opacity } : {}),
          ...(command.payload.ends !== undefined ? { ends: command.payload.ends } : {})
        }
        return {
          ok: true,
          project: {
            ...current,
            actions: {
              ...current.actions,
              [action.id]: {
                ...action,
                brushId: nextStroke.brushId,
                color: nextStroke.color,
                size: nextStroke.size,
                opacity: nextStroke.opacity
              }
            },
            paths: {
              ...current.paths,
              [action.id]: {
                ...path,
                stroke: nextStroke,
                fill: command.payload.fill !== undefined ? command.payload.fill : path.fill,
                widthProfile:
                  command.payload.widthProfile !== undefined
                    ? command.payload.widthProfile
                    : path.widthProfile
              }
            },
            updatedAt: now
          }
        }
      }

      case 'path.pathfinder': {
        const cel = current.cels[command.payload.celId]
        const pathA = current.paths[command.payload.actionIdA]
        const pathB = current.paths[command.payload.actionIdB]
        if (!cel || !pathA || !pathB) {
          return { ok: false, error: 'Cel or paths not found' }
        }
        const results = booleanOpPaths(command.payload.op, pathA, pathB, () => newId())
        const nextActions = { ...current.actions }
        const nextPaths = { ...current.paths }
        delete nextActions[command.payload.actionIdA]
        delete nextActions[command.payload.actionIdB]
        delete nextPaths[command.payload.actionIdA]
        delete nextPaths[command.payload.actionIdB]

        const newIds: string[] = []
        for (const resPath of results) {
          const aid = newId()
          newIds.push(aid)
          nextPaths[aid] = resPath
          nextActions[aid] = {
            id: aid,
            type: 'path',
            brushId: resPath.stroke?.brushId ?? 'pen-gel',
            color: resPath.stroke?.color ?? resPath.fill ?? '#1E1E22',
            size: resPath.stroke?.size ?? 4,
            opacity: resPath.stroke?.opacity ?? 1,
            seed: resPath.stroke?.seed ?? 1,
            transform: { ...DEFAULT_TRANSFORM },
            source: command.source ?? 'user',
            pointOffset: 0,
            pointCount: 0
          }
        }
        const filteredActionIds = cel.actionIds.filter(
          (id) => id !== command.payload.actionIdA && id !== command.payload.actionIdB
        )
        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: { ...cel, actionIds: [...filteredActionIds, ...newIds] }
            },
            actions: nextActions,
            paths: nextPaths,
            updatedAt: now
          }
        }
      }

      case 'regionFill.add': {
        const id = command.payload.id ?? newId()
        return {
          ok: true,
          project: {
            ...current,
            regionFills: {
              ...current.regionFills,
              [id]: {
                id,
                pathIds: command.payload.pathIds,
                x: command.payload.x,
                y: command.payload.y,
                color: command.payload.color
              }
            },
            updatedAt: now
          }
        }
      }

      case 'regionFill.delete': {
        if (!current.regionFills[command.payload.id]) {
          return { ok: false, error: 'Region fill not found' }
        }
        const nextFills = { ...current.regionFills }
        delete nextFills[command.payload.id]
        return {
          ok: true,
          project: {
            ...current,
            regionFills: nextFills,
            updatedAt: now
          }
        }
      }

      case 'shapeBuilder.apply': {
        const cel = current.cels[command.payload.celId]
        if (!cel) return { ok: false, error: 'Cel not found' }
        const celPathItems = cel.actionIds
          .map((aid) => ({ actionId: aid, path: current.paths[aid] }))
          .filter((x): x is { actionId: string; path: NonNullable<typeof x.path> } => Boolean(x.path))
        const regions = extractPlanarRegions(celPathItems)
        if (regions.length === 0) return { ok: false, error: 'No enclosed regions found' }

        const touchedIdx = new Set<number>()
        for (let i = 0; i < regions.length; i++) {
          const r = regions[i]!
          if (command.payload.points.some((pt) => pointInPolygon(pt, r.polygon))) {
            touchedIdx.add(i)
          }
        }
        if (touchedIdx.size === 0) return { ok: false, error: 'No region hit' }

        const involvedPathIds = new Set<string>()
        for (const idx of touchedIdx) {
          for (const pid of regions[idx]!.sourcePathIds) involvedPathIds.add(pid)
        }
        const firstPath = current.paths[[...involvedPathIds][0] ?? celPathItems[0]!.actionId]
        const baseStroke = firstPath?.stroke ?? {
          brushId: 'pen-gel',
          color: '#1E1E22',
          size: 4,
          opacity: 1,
          seed: 1,
          ends: 'round' as const
        }

        const nextActions = { ...current.actions }
        const nextPaths = { ...current.paths }
        for (const pid of involvedPathIds) {
          delete nextActions[pid]
          delete nextPaths[pid]
        }

        const remainingRegions = regions.filter(
          (r, idx) =>
            !touchedIdx.has(idx) && r.sourcePathIds.some((pid) => involvedPathIds.has(pid))
        )
        const newIds: string[] = []
        const pushNewPath = (pd: ReturnType<typeof polygonsToPathData>): void => {
          const aid = newId()
          newIds.push(aid)
          nextPaths[aid] = pd
          nextActions[aid] = {
            id: aid,
            type: 'path',
            brushId: pd.stroke?.brushId ?? 'pen-gel',
            color: pd.stroke?.color ?? pd.fill ?? '#1E1E22',
            size: pd.stroke?.size ?? 4,
            opacity: pd.stroke?.opacity ?? 1,
            seed: pd.stroke?.seed ?? 1,
            transform: { ...DEFAULT_TRANSFORM },
            source: command.source ?? 'user',
            pointOffset: 0,
            pointCount: 0
          }
        }

        for (const rem of remainingRegions) {
          pushNewPath(polygonsToPathData([rem.polygon], baseStroke, firstPath?.fill ?? null, () => newId()))
        }
        if (command.payload.mode === 'merge' || command.payload.mode === 'fill') {
          const touchedPolys = [...touchedIdx].map((idx) => regions[idx]!.polygon)
          const mergedPolys =
            command.payload.mode === 'merge' ? mergeRegionCycles(touchedPolys) : touchedPolys
          pushNewPath(
            polygonsToPathData(
              mergedPolys.length > 0 ? mergedPolys : touchedPolys,
              baseStroke,
              command.payload.color ?? firstPath?.fill ?? '#B4233C',
              () => newId()
            )
          )
        }

        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: {
                ...cel,
                actionIds: [
                  ...cel.actionIds.filter((id) => !involvedPathIds.has(id)),
                  ...newIds
                ]
              }
            },
            actions: nextActions,
            paths: nextPaths,
            updatedAt: now
          }
        }
      }

      case 'text.toPaths': {
        const cel = current.cels[command.payload.celId]
        const textData = current.texts[command.payload.actionId]
        if (!cel || !textData) {
          return { ok: false, error: 'Cel or text not found' }
        }
        const chars = Array.from(textData.content)
        const charW = textData.size * 0.58 + textData.spacing
        const totalW = chars.length * charW
        const startX =
          textData.align === 'center'
            ? textData.x - totalW / 2
            : textData.align === 'right'
              ? textData.x - totalW
              : textData.x
        const subpaths = chars.map((_, idx) => {
          const cx = startX + idx * charW
          const cy = textData.y - textData.size * 0.8
          const w = Math.max(4, textData.size * 0.52)
          const h = Math.max(6, textData.size * 0.85)
          return createRectPath(cx, cy, w, h, null, textData.color, () => newId()).subpaths[0]!
        })
        const pathData = {
          subpaths,
          stroke: null,
          fill: textData.color,
          widthProfile: []
        }
        const nextTexts = { ...current.texts }
        delete nextTexts[command.payload.actionId]
        const existingAction = current.actions[command.payload.actionId]
        return {
          ok: true,
          project: {
            ...current,
            actions: {
              ...current.actions,
              [command.payload.actionId]: {
                ...(existingAction ?? {
                  id: command.payload.actionId,
                  brushId: 'pen-gel',
                  color: textData.color,
                  size: 2,
                  opacity: 1,
                  seed: 1,
                  transform: { ...DEFAULT_TRANSFORM },
                  source: command.source ?? 'user',
                  pointOffset: 0,
                  pointCount: 0
                }),
                type: 'path'
              }
            },
            texts: nextTexts,
            paths: { ...current.paths, [command.payload.actionId]: pathData },
            updatedAt: now
          }
        }
      }

      case 'path.segmentDelete': {
        const cel = current.cels[command.payload.celId]
        const path = current.paths[command.payload.actionId]
        if (!cel || !path) return { ok: false, error: 'Path or cel not found' }
        const sp = path.subpaths[command.payload.subpathIndex]
        if (!sp) return { ok: false, error: 'Subpath not found' }
        const { subpaths: splitSps, openedClosedShape } = deleteSegmentInSubpath(
          sp,
          command.payload.segmentIndex
        )
        const nextSubpaths = [
          ...path.subpaths.slice(0, command.payload.subpathIndex),
          ...splitSps,
          ...path.subpaths.slice(command.payload.subpathIndex + 1)
        ].filter((s) => s.nodes.length >= 2)

        if (nextSubpaths.length === 0) {
          const nextActions = { ...current.actions }
          delete nextActions[command.payload.actionId]
          const nextPaths = { ...current.paths }
          delete nextPaths[command.payload.actionId]
          return {
            ok: true,
            project: {
              ...current,
              cels: {
                ...current.cels,
                [cel.id]: {
                  ...cel,
                  actionIds: cel.actionIds.filter((id) => id !== command.payload.actionId)
                }
              },
              actions: nextActions,
              paths: nextPaths,
              updatedAt: now
            }
          }
        }

        return {
          ok: true,
          project: {
            ...current,
            paths: {
              ...current.paths,
              [command.payload.actionId]: {
                ...path,
                subpaths: nextSubpaths,
                fill: openedClosedShape ? null : path.fill
              }
            },
            updatedAt: now
          }
        }
      }

      case 'path.mergeEndNodes': {
        const cel = current.cels[command.payload.celId]
        const draggedPath = current.paths[command.payload.draggedActionId]
        const targetPath = current.paths[command.payload.targetActionId]
        if (!cel || !draggedPath || !targetPath) {
          return { ok: false, error: 'Cel or paths not found' }
        }

        const flipNode = (n: typeof draggedPath.subpaths[0]['nodes'][0]) => ({
          ...n,
          inX: n.outX,
          inY: n.outY,
          outX: n.inX,
          outY: n.inY
        })

        if (command.payload.draggedActionId === command.payload.targetActionId) {
          const nextSubpaths = draggedPath.subpaths.map((sp) => {
            if (sp.closed || sp.nodes.length < 2) return sp
            const first = sp.nodes[0]!
            const last = sp.nodes[sp.nodes.length - 1]!
            const matchesEnds =
              (first.id === command.payload.draggedNodeId && last.id === command.payload.targetNodeId) ||
              (last.id === command.payload.draggedNodeId && first.id === command.payload.targetNodeId)
            if (!matchesEnds) return sp
            const targetIsFirst = first.id === command.payload.targetNodeId
            const keep = targetIsFirst ? first : last
            const drop = targetIsFirst ? last : first
            const mergedNode = {
              ...keep,
              inX: targetIsFirst ? drop.inX : keep.inX,
              inY: targetIsFirst ? drop.inY : keep.inY,
              outX: targetIsFirst ? keep.outX : drop.outX,
              outY: targetIsFirst ? keep.outY : drop.outY
            }
            const middle = sp.nodes.slice(1, -1)
            return {
              closed: true,
              nodes: targetIsFirst ? [mergedNode, ...middle] : [...middle, mergedNode]
            }
          })
          return {
            ok: true,
            project: {
              ...current,
              paths: {
                ...current.paths,
                [command.payload.draggedActionId]: { ...draggedPath, subpaths: nextSubpaths }
              },
              updatedAt: now
            }
          }
        }

        // Different paths: dragged line takes targetPath's style, and merges at the end node
        const spDragIdx = draggedPath.subpaths.findIndex((sp) =>
          !sp.closed && (sp.nodes[0]?.id === command.payload.draggedNodeId || sp.nodes[sp.nodes.length - 1]?.id === command.payload.draggedNodeId)
        )
        const spTargIdx = targetPath.subpaths.findIndex((sp) =>
          !sp.closed && (sp.nodes[0]?.id === command.payload.targetNodeId || sp.nodes[sp.nodes.length - 1]?.id === command.payload.targetNodeId)
        )
        if (spDragIdx === -1 || spTargIdx === -1) {
          return { ok: false, error: 'End nodes not found on open subpaths' }
        }
        const spDrag = draggedPath.subpaths[spDragIdx]!
        const spTarg = targetPath.subpaths[spTargIdx]!
        // Orient target so targetNode is at the end, and dragged so draggedNode is at the start
        const targOrdered =
          spTarg.nodes[spTarg.nodes.length - 1]!.id === command.payload.targetNodeId
            ? [...spTarg.nodes]
            : [...spTarg.nodes].reverse().map(flipNode)
        const dragOrdered =
          spDrag.nodes[0]!.id === command.payload.draggedNodeId
            ? [...spDrag.nodes]
            : [...spDrag.nodes].reverse().map(flipNode)

        const targEnd = targOrdered[targOrdered.length - 1]!
        const dragStart = dragOrdered[0]!
        const seamNode = {
          ...targEnd,
          outX: dragStart.outX,
          outY: dragStart.outY
        }
        const mergedSubpath = {
          closed: false,
          nodes: [...targOrdered.slice(0, -1), seamNode, ...dragOrdered.slice(1)]
        }

        const nextTargetSubpaths = [
          ...targetPath.subpaths.slice(0, spTargIdx),
          mergedSubpath,
          ...targetPath.subpaths.slice(spTargIdx + 1),
          ...draggedPath.subpaths.filter((_, idx) => idx !== spDragIdx)
        ]

        const nextActions = { ...current.actions }
        delete nextActions[command.payload.draggedActionId]
        const nextPaths = {
          ...current.paths,
          [command.payload.targetActionId]: {
            ...targetPath,
            subpaths: nextTargetSubpaths
          }
        }
        delete nextPaths[command.payload.draggedActionId]

        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: {
                ...cel,
                actionIds: cel.actionIds.filter((id) => id !== command.payload.draggedActionId)
              }
            },
            actions: nextActions,
            paths: nextPaths,
            updatedAt: now
          }
        }
      }

      case 'path.duplicate': {
        const cel = current.cels[command.payload.celId]
        if (!cel) return { ok: false, error: 'Cel not found' }
        const nextActions = { ...current.actions }
        const nextPaths = { ...current.paths }
        const newIds: string[] = []
        for (const srcId of command.payload.actionIds) {
          const srcPath = current.paths[srcId]
          const srcAction = current.actions[srcId]
          if (!srcPath || !srcAction) continue
          const nid = newId()
          newIds.push(nid)
          const cloned = transformPathData(
            {
              ...srcPath,
              subpaths: srcPath.subpaths.map((sp) => ({
                ...sp,
                nodes: sp.nodes.map((n) => ({ ...n, id: newId() }))
              }))
            },
            { dx: command.payload.dx, dy: command.payload.dy }
          )
          nextPaths[nid] = cloned
          nextActions[nid] = { ...srcAction, id: nid }
        }
        if (newIds.length === 0) return { ok: false, error: 'No paths duplicated' }
        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: { ...cel, actionIds: [...cel.actionIds, ...newIds] }
            },
            actions: nextActions,
            paths: nextPaths,
            updatedAt: now
          }
        }
      }

      case 'path.paste': {
        const cel = current.cels[command.payload.celId]
        if (!cel) return { ok: false, error: 'Cel not found' }
        const nextActions = { ...current.actions }
        const nextPaths = { ...current.paths }
        const newIds: string[] = []
        for (const srcPath of command.payload.paths) {
          const nid = newId()
          newIds.push(nid)
          const pasted = transformPathData(
            {
              ...srcPath,
              subpaths: srcPath.subpaths.map((sp) => ({
                ...sp,
                nodes: sp.nodes.map((n) => ({ ...n, id: newId() }))
              }))
            },
            { dx: command.payload.dx, dy: command.payload.dy }
          )
          nextPaths[nid] = pasted
          nextActions[nid] = {
            id: nid,
            type: 'path',
            brushId: pasted.stroke?.brushId ?? 'pen-gel',
            color: pasted.stroke?.color ?? pasted.fill ?? '#000000',
            size: pasted.stroke?.size ?? 4,
            opacity: pasted.stroke?.opacity ?? 1,
            seed: pasted.stroke?.seed ?? 1,
            transform: { ...DEFAULT_TRANSFORM },
            source: command.source ?? 'user',
            pointOffset: 0,
            pointCount: 0
          }
        }
        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: { ...cel, actionIds: [...cel.actionIds, ...newIds] }
            },
            actions: nextActions,
            paths: nextPaths,
            updatedAt: now
          }
        }
      }

      case 'path.deleteMany': {
        const cel = current.cels[command.payload.celId]
        if (!cel) return { ok: false, error: 'Cel not found' }
        const delSet = new Set(command.payload.actionIds)
        const nextActions = { ...current.actions }
        const nextPaths = { ...current.paths }
        for (const id of delSet) {
          delete nextActions[id]
          delete nextPaths[id]
        }
        return {
          ok: true,
          project: {
            ...current,
            cels: {
              ...current.cels,
              [cel.id]: { ...cel, actionIds: cel.actionIds.filter((id) => !delSet.has(id)) }
            },
            actions: nextActions,
            paths: nextPaths,
            updatedAt: now
          }
        }
      }

      case 'path.group': {
        const gid = command.payload.groupId ?? newId()
        const nextPaths = { ...current.paths }
        for (const id of command.payload.actionIds) {
          const p = nextPaths[id]
          if (p) nextPaths[id] = { ...p, groupId: gid }
        }
        return {
          ok: true,
          project: { ...current, paths: nextPaths, updatedAt: now }
        }
      }

      case 'path.ungroup': {
        const nextPaths = { ...current.paths }
        for (const id of command.payload.actionIds) {
          const p = nextPaths[id]
          if (p) nextPaths[id] = { ...p, groupId: null }
        }
        return {
          ok: true,
          project: { ...current, paths: nextPaths, updatedAt: now }
        }
      }

      case 'path.reorder': {
        const cel = current.cels[command.payload.celId]
        if (!cel) return { ok: false, error: 'Cel not found' }
        const sel = new Set(command.payload.actionIds)
        const arr = [...cel.actionIds]
        if (command.payload.position === 'front') {
          const rest = arr.filter((id) => !sel.has(id))
          const picked = arr.filter((id) => sel.has(id))
          return {
            ok: true,
            project: {
              ...current,
              cels: { ...current.cels, [cel.id]: { ...cel, actionIds: [...rest, ...picked] } },
              updatedAt: now
            }
          }
        }
        if (command.payload.position === 'back') {
          const rest = arr.filter((id) => !sel.has(id))
          const picked = arr.filter((id) => sel.has(id))
          return {
            ok: true,
            project: {
              ...current,
              cels: { ...current.cels, [cel.id]: { ...cel, actionIds: [...picked, ...rest] } },
              updatedAt: now
            }
          }
        }
        if (command.payload.position === 'forward') {
          for (let i = arr.length - 2; i >= 0; i--) {
            if (sel.has(arr[i]!) && !sel.has(arr[i + 1]!)) {
              const tmp = arr[i]!
              arr[i] = arr[i + 1]!
              arr[i + 1] = tmp
            }
          }
        } else {
          for (let i = 1; i < arr.length; i++) {
            if (sel.has(arr[i]!) && !sel.has(arr[i - 1]!)) {
              const tmp = arr[i]!
              arr[i] = arr[i - 1]!
              arr[i - 1] = tmp
            }
          }
        }
        return {
          ok: true,
          project: {
            ...current,
            cels: { ...current.cels, [cel.id]: { ...cel, actionIds: arr } },
            updatedAt: now
          }
        }
      }

      case 'path.setFlags': {
        const nextPaths = { ...current.paths }
        for (const id of command.payload.actionIds) {
          const p = nextPaths[id]
          if (!p) continue
          nextPaths[id] = {
            ...p,
            ...(command.payload.locked !== undefined ? { locked: command.payload.locked } : {}),
            ...(command.payload.hidden !== undefined ? { hidden: command.payload.hidden } : {})
          }
        }
        return {
          ok: true,
          project: { ...current, paths: nextPaths, updatedAt: now }
        }
      }

      case 'path.nodesMove': {
        const path = current.paths[command.payload.actionId]
        if (!path) return { ok: false, error: 'Path not found' }
        const idSet = new Set(command.payload.nodeIds)
        const nextSubpaths = path.subpaths.map((sp) => ({
          ...sp,
          nodes: sp.nodes.map((n) =>
            idSet.has(n.id) ? { ...n, x: n.x + command.payload.dx, y: n.y + command.payload.dy } : n
          )
        }))
        return {
          ok: true,
          project: {
            ...current,
            paths: { ...current.paths, [command.payload.actionId]: { ...path, subpaths: nextSubpaths } },
            updatedAt: now
          }
        }
      }

      case 'path.insertBetweenSelected': {
        const path = current.paths[command.payload.actionId]
        if (!path) return { ok: false, error: 'Path not found' }
        const idSet = new Set(command.payload.nodeIds)
        let totalInserted = 0
        const nextSubpaths = path.subpaths.map((sp) => {
          const { subpath, insertedIds } = insertMidpointsInSelectedSegments(sp, idSet, () => newId())
          totalInserted += insertedIds.length
          return subpath
        })
        if (totalInserted === 0) {
          return { ok: false, error: 'Selected nodes must be neighbors on the same path' }
        }
        return {
          ok: true,
          project: {
            ...current,
            paths: { ...current.paths, [command.payload.actionId]: { ...path, subpaths: nextSubpaths } },
            updatedAt: now
          }
        }
      }

      case 'path.segmentBend': {
        const path = current.paths[command.payload.actionId]
        if (!path) return { ok: false, error: 'Path not found' }
        const sp = path.subpaths[command.payload.subpathIndex]
        if (!sp) return { ok: false, error: 'Subpath not found' }
        const updatedSp = bendSegmentInSubpath(
          sp,
          command.payload.segmentIndex,
          command.payload.t,
          command.payload.dx,
          command.payload.dy
        )
        const nextSubpaths = [...path.subpaths]
        nextSubpaths[command.payload.subpathIndex] = updatedSp
        return {
          ok: true,
          project: {
            ...current,
            paths: { ...current.paths, [command.payload.actionId]: { ...path, subpaths: nextSubpaths } },
            updatedAt: now
          }
        }
      }

      case 'path.segmentKind': {
        const path = current.paths[command.payload.actionId]
        if (!path) return { ok: false, error: 'Path not found' }
        const sp = path.subpaths[command.payload.subpathIndex]
        if (!sp) return { ok: false, error: 'Subpath not found' }
        const updatedSp = setSegmentKindInSubpath(sp, command.payload.segmentIndex, command.payload.kind)
        const nextSubpaths = [...path.subpaths]
        nextSubpaths[command.payload.subpathIndex] = updatedSp
        return {
          ok: true,
          project: {
            ...current,
            paths: { ...current.paths, [command.payload.actionId]: { ...path, subpaths: nextSubpaths } },
            updatedAt: now
          }
        }
      }

      case 'path.setRotationCenter': {
        const nextPaths = { ...current.paths }
        const hasPoint =
          command.payload.x !== null &&
          command.payload.x !== undefined &&
          command.payload.y !== null &&
          command.payload.y !== undefined
        for (const id of command.payload.actionIds) {
          const p = nextPaths[id]
          if (!p) continue
          nextPaths[id] = {
            ...p,
            rotationCenter: hasPoint
              ? { x: command.payload.x!, y: command.payload.y! }
              : null
          }
        }
        return {
          ok: true,
          project: { ...current, paths: nextPaths, updatedAt: now }
        }
      }

      case 'path.rotateAroundCenter': {
        const validPaths = command.payload.actionIds
          .map((id) => ({ id, path: current.paths[id] }))
          .filter((x): x is { id: string; path: NonNullable<typeof x.path> } => Boolean(x.path))
        if (validPaths.length === 0) return { ok: false, error: 'Path not found' }

        const nextPaths = { ...current.paths }
        if (command.payload.pivotX !== undefined && command.payload.pivotY !== undefined) {
          for (const item of validPaths) {
            if (item.path.locked) continue
            nextPaths[item.id] = transformPathData(item.path, {
              rotationDeg: command.payload.rotationDeg,
              pivotX: command.payload.pivotX,
              pivotY: command.payload.pivotY,
              scaleStrokeWidth: command.payload.scaleStrokeWidth
            })
          }
        } else {
          // Each ungrouped object or each group rotates around its own rotationCenter or box center
          const boxGroups = getSelectionBoxGroups(current.paths, command.payload.actionIds)
          for (const grpIds of boxGroups) {
            const grpPaths = grpIds.map((id) => current.paths[id]).filter((p): p is NonNullable<typeof p> => Boolean(p))
            const ob = getOrientedPathsBounds(grpPaths)
            const firstCustom = grpPaths.find((p) => Boolean(p.rotationCenter))?.rotationCenter
            const px = firstCustom?.x ?? ob.cx
            const py = firstCustom?.y ?? ob.cy
            for (const gid of grpIds) {
              const p = current.paths[gid]
              if (!p || p.locked) continue
              nextPaths[gid] = transformPathData(p, {
                rotationDeg: command.payload.rotationDeg,
                pivotX: px,
                pivotY: py
              })
            }
          }
        }
        return {
          ok: true,
          project: { ...current, paths: nextPaths, updatedAt: now }
        }
      }

      case 'path.resetBoxAngle': {
        const nextPaths = { ...current.paths }
        for (const id of command.payload.actionIds) {
          const p = nextPaths[id]
          if (!p) continue
          nextPaths[id] = { ...p, boxAngleDeg: 0 }
        }
        return {
          ok: true,
          project: { ...current, paths: nextPaths, updatedAt: now }
        }
      }
    }
  }
}
