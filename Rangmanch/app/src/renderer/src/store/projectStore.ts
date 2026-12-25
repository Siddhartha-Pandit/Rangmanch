import { create } from 'zustand'
import type { AutosaveMeta } from '../../../main/rgm/storage'
import type { RangmanchBridge } from '../../../preload/index'
import {
  CommandProcessor,
  createEmptyProject,
  type CommandResult,
  type CreateProjectOptions
} from '../../../shared/commands'
import type { Project } from '../../../shared/schema'

export interface RecentProjectItem {
  path: string
  name: string
  width: number
  height: number
  lastOpened: string
  missing?: boolean
}

function getBridge(): RangmanchBridge | undefined {
  return (window as unknown as { rangmanch?: RangmanchBridge }).rangmanch
}

interface ProjectStoreState {
  screen: 'start' | 'studio'
  project: Project | null
  processor: CommandProcessor | null
  filePath: string | null
  isDirty: boolean
  autoSaveEnabled: boolean
  lastSavedAt: string | null
  statusError: string | null
  activeLayerId: string | null
  activeBrushId: string
  currentFrame: number
  isPlaying: boolean
  loopPlayback: boolean
  onionSkin: boolean
  brushColor: string
  brushSize: number
  brushOpacity: number
  eraserSize: number
  eraserOpacity: number
  eraserMode: 'partial' | 'whole'
  recentColors: string[]
  savedSwatches: string[]
  recentProjects: RecentProjectItem[]
  pendingRecovery: AutosaveMeta | null
  assetDataUrls: Record<string, string>
  createProject: (options: CreateProjectOptions) => Project
  loadOpenedProject: (project: Project, filePath: string | null, recent?: RecentProjectItem[]) => void
  dispatchCommand: (rawCommand: unknown) => CommandResult
  undo: () => CommandResult
  redo: () => CommandResult
  canUndo: () => boolean
  canRedo: () => boolean
  setBrushColor: (color: string) => void
  setActiveBrushId: (brushId: string) => void
  setActiveLayerId: (layerId: string) => void
  setCurrentFrame: (frame: number) => void
  setIsPlaying: (playing: boolean) => void
  setLoopPlayback: (loop: boolean) => void
  setOnionSkin: (enabled: boolean) => void
  setBrushSize: (size: number) => void
  setBrushOpacity: (opacity: number) => void
  setEraserSize: (size: number) => void
  setEraserOpacity: (opacity: number) => void
  setEraserMode: (mode: 'partial' | 'whole') => void
  saveSwatch: (color: string) => void
  setAutoSaveEnabled: (enabled: boolean) => void
  goHome: () => void
  clearStatusError: () => void
  refreshRecentAndRecovery: () => Promise<void>
  saveCurrentProject: (forceSaveAs?: boolean) => Promise<{ ok: boolean; error?: string }>
  openProjectDialog: () => Promise<void>
  openProjectPath: (path: string) => Promise<void>
  removeRecentProject: (path: string) => Promise<void>
  restoreAutosave: (projectId: string) => Promise<void>
  discardAutosave: (projectId: string) => Promise<void>
  triggerAutosave: () => Promise<void>
  importMediaDialog: () => Promise<void>
  importMediaPath: (filePath: string) => Promise<void>
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  screen: 'start',
  project: null,
  processor: null,
  filePath: null,
  isDirty: false,
  autoSaveEnabled: true,
  lastSavedAt: null,
  statusError: null,
  activeLayerId: null,
  activeBrushId: 'pen-gel',
  currentFrame: 1,
  isPlaying: false,
  loopPlayback: true,
  onionSkin: false,
  brushColor: '#B4233C',
  brushSize: 16,
  brushOpacity: 100,
  eraserSize: 28,
  eraserOpacity: 100,
  eraserMode: 'partial',
  recentColors: ['#B4233C', '#1F4E9A', '#1E1E22'],
  savedSwatches: ['#B4233C', '#1F4E9A', '#1E7A46', '#1E1E22', '#FFFFFF'],
  recentProjects: [],
  pendingRecovery: null,
  assetDataUrls: {},

  createProject: (options) => {
    const project = createEmptyProject(options)
    const processor = new CommandProcessor(project)
    set({
      screen: 'studio',
      project,
      processor,
      filePath: null,
      isDirty: false,
      lastSavedAt: null,
      statusError: null,
      activeLayerId: project.layerOrder[0] ?? null,
      currentFrame: 1,
      isPlaying: false
    })
    return project
  },

  loadOpenedProject: (project, filePath, recent) => {
    const processor = new CommandProcessor(project)
    set((state) => ({
      screen: 'studio',
      project,
      processor,
      filePath,
      isDirty: false,
      lastSavedAt: project.updatedAt,
      statusError: null,
      activeLayerId: project.layerOrder[0] ?? null,
      currentFrame: 1,
      isPlaying: false,
      recentProjects: recent ?? state.recentProjects
    }))
  },

  dispatchCommand: (rawCommand) => {
    const { processor } = get()
    if (!processor) {
      return { ok: false, error: 'No active project' }
    }
    const result = processor.execute(rawCommand)
    if (result.ok) {
      set({ project: result.project, isDirty: true, statusError: null })
    }
    return result
  },

  undo: () => {
    const { processor } = get()
    if (!processor) {
      return { ok: false, error: 'No active project' }
    }
    const result = processor.undo()
    if (result.ok) {
      set({ project: result.project, isDirty: true })
    }
    return result
  },

  redo: () => {
    const { processor } = get()
    if (!processor) {
      return { ok: false, error: 'No active project' }
    }
    const result = processor.redo()
    if (result.ok) {
      set({ project: result.project, isDirty: true })
    }
    return result
  },

  canUndo: () => get().processor?.canUndo() ?? false,

  canRedo: () => get().processor?.canRedo() ?? false,

  setBrushColor: (color) =>
    set((state) => ({
      brushColor: color,
      recentColors: [color, ...state.recentColors.filter((c) => c !== color)].slice(0, 12)
    })),

  setActiveBrushId: (brushId) => set({ activeBrushId: brushId }),

  setActiveLayerId: (layerId) => set({ activeLayerId: layerId }),

  setCurrentFrame: (frame) =>
    set((state) => {
      const maxFrame = state.project?.durationFrames ?? 1
      return { currentFrame: Math.max(1, Math.min(maxFrame, Math.round(frame))) }
    }),

  setIsPlaying: (playing) => set({ isPlaying: playing }),

  setLoopPlayback: (loop) => set({ loopPlayback: loop }),

  setOnionSkin: (enabled) => set({ onionSkin: enabled }),

  setBrushSize: (size) => set({ brushSize: Math.min(1000, Math.max(1, Math.round(size))) }),

  setBrushOpacity: (opacity) =>
    set({ brushOpacity: Math.min(100, Math.max(1, Math.round(opacity))) }),

  setEraserSize: (size) => set({ eraserSize: Math.min(1000, Math.max(1, Math.round(size))) }),

  setEraserOpacity: (opacity) =>
    set({ eraserOpacity: Math.min(100, Math.max(1, Math.round(opacity))) }),

  setEraserMode: (mode) => set({ eraserMode: mode }),

  saveSwatch: (color) =>
    set((state) => ({
      savedSwatches: state.savedSwatches.includes(color)
        ? state.savedSwatches
        : [...state.savedSwatches, color]
    })),

  setAutoSaveEnabled: (enabled) => set({ autoSaveEnabled: enabled }),

  goHome: () => {
    set({ screen: 'start', statusError: null })
  },

  clearStatusError: () => set({ statusError: null }),

  refreshRecentAndRecovery: async () => {
    const bridge = getBridge()
    if (!bridge) return
    const [recent, autosaves] = await Promise.all([
      bridge.getRecentProjects(),
      bridge.listAutosaves()
    ])
    set({
      recentProjects: recent,
      pendingRecovery: autosaves[0] ?? null
    })
  },

  saveCurrentProject: async (forceSaveAs = false) => {
    const bridge = getBridge()
    const { project, filePath } = get()
    if (!bridge || !project) {
      return { ok: false, error: 'Nothing to save' }
    }
    const res = await bridge.saveProject(project, filePath, forceSaveAs)
    if (res.ok) {
      set({
        filePath: res.filePath,
        isDirty: false,
        lastSavedAt: new Date().toISOString(),
        recentProjects: res.recent,
        statusError: null
      })
      return { ok: true }
    }
    if (!res.canceled && res.error) {
      set({ statusError: res.error })
    }
    return { ok: false, error: res.error }
  },

  openProjectDialog: async () => {
    const bridge = getBridge()
    if (!bridge) return
    const res = await bridge.openProjectDialog()
    if (res.ok) {
      get().loadOpenedProject(res.project, res.filePath, res.recent)
    } else if (!res.canceled && res.error) {
      set({ statusError: res.error })
    }
  },

  openProjectPath: async (path) => {
    const bridge = getBridge()
    if (!bridge) return
    const res = await bridge.openProjectPath(path)
    if (res.ok) {
      get().loadOpenedProject(res.project, res.filePath, res.recent)
    } else if (res.error) {
      set({ statusError: res.error })
      const recent = await bridge.getRecentProjects()
      set({ recentProjects: recent })
    }
  },

  removeRecentProject: async (path) => {
    const bridge = getBridge()
    if (bridge) {
      const recent = await bridge.removeRecentProject(path)
      set({ recentProjects: recent })
      return
    }
    set((state) => ({
      recentProjects: state.recentProjects.filter((item) => item.path !== path)
    }))
  },

  restoreAutosave: async (projectId) => {
    const bridge = getBridge()
    if (!bridge) return
    const res = await bridge.restoreAutosave(projectId)
    if (res.ok) {
      get().loadOpenedProject(res.project, res.filePath)
      set({ isDirty: true, pendingRecovery: null })
    } else {
      set({ statusError: res.error, pendingRecovery: null })
    }
  },

  discardAutosave: async (projectId) => {
    const bridge = getBridge()
    if (!bridge) return
    await bridge.clearAutosave(projectId)
    const autosaves = await bridge.listAutosaves()
    set({ pendingRecovery: autosaves[0] ?? null })
  },

  triggerAutosave: async () => {
    const bridge = getBridge()
    const { project, filePath, lastSavedAt, isDirty } = get()
    if (!bridge || !project || !isDirty) return
    await bridge.writeAutosave(project, filePath, lastSavedAt)
  },

  importMediaDialog: async () => {
    const bridge = getBridge()
    if (!bridge) return
    const res = await bridge.importMediaDialog()
    if (res.ok) {
      const layerId = globalThis.crypto.randomUUID()
      const cmdRes = get().dispatchCommand({
        type: 'asset.import',
        payload: { layerId, asset: res.asset }
      })
      if (cmdRes.ok) {
        set((state) => ({
          activeLayerId: layerId,
          assetDataUrls: { ...state.assetDataUrls, [res.asset.id]: res.dataUrl },
          statusError: res.warning ?? null
        }))
      }
    } else if (!res.canceled && res.error) {
      set({ statusError: res.error })
    }
  },

  importMediaPath: async (filePath) => {
    const bridge = getBridge()
    if (!bridge) return
    const res = await bridge.importMediaPath(filePath)
    if (res.ok) {
      const layerId = globalThis.crypto.randomUUID()
      const cmdRes = get().dispatchCommand({
        type: 'asset.import',
        payload: { layerId, asset: res.asset }
      })
      if (cmdRes.ok) {
        set((state) => ({
          activeLayerId: layerId,
          assetDataUrls: { ...state.assetDataUrls, [res.asset.id]: res.dataUrl },
          statusError: res.warning ?? null
        }))
      }
    } else if (res.error) {
      set({ statusError: res.error })
    }
  }
}))
