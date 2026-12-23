import {
  DEFAULT_TRANSFORM,
  validateProject,
  type Cel,
  type DrawingAction,
  type Layer,
  type Project,
  type StrokePoint
} from '../schema'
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
    assets: {},
    rigs: {},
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
      case 'stroke.erase': {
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

        const isErase = command.type === 'stroke.erase'
        const action: DrawingAction = {
          id: actionId,
          type: isErase ? 'erase' : 'stroke',
          brushId: command.payload.brushId,
          color: isErase ? '#000000' : command.payload.color,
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
    }
  }
}
