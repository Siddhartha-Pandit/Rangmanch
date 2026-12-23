import { create } from 'zustand'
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

interface ProjectStoreState {
  screen: 'start' | 'studio'
  project: Project | null
  processor: CommandProcessor | null
  activeLayerId: string | null
  brushColor: string
  brushSize: number
  brushOpacity: number
  eraserSize: number
  eraserOpacity: number
  eraserMode: 'partial' | 'whole'
  recentColors: string[]
  savedSwatches: string[]
  recentProjects: RecentProjectItem[]
  createProject: (options: CreateProjectOptions) => Project
  dispatchCommand: (rawCommand: unknown) => CommandResult
  undo: () => CommandResult
  redo: () => CommandResult
  canUndo: () => boolean
  canRedo: () => boolean
  setBrushColor: (color: string) => void
  setBrushSize: (size: number) => void
  setBrushOpacity: (opacity: number) => void
  setEraserSize: (size: number) => void
  setEraserOpacity: (opacity: number) => void
  setEraserMode: (mode: 'partial' | 'whole') => void
  saveSwatch: (color: string) => void
  goHome: () => void
  removeRecentProject: (path: string) => void
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  screen: 'start',
  project: null,
  processor: null,
  activeLayerId: null,
  brushColor: '#B4233C',
  brushSize: 16,
  brushOpacity: 100,
  eraserSize: 28,
  eraserOpacity: 100,
  eraserMode: 'partial',
  recentColors: ['#B4233C', '#1F4E9A', '#1E1E22'],
  savedSwatches: ['#B4233C', '#1F4E9A', '#1E7A46', '#1E1E22', '#FFFFFF'],
  recentProjects: [],

  createProject: (options) => {
    const project = createEmptyProject(options)
    const processor = new CommandProcessor(project)
    set({
      screen: 'studio',
      project,
      processor,
      activeLayerId: project.layerOrder[0] ?? null
    })
    return project
  },

  dispatchCommand: (rawCommand) => {
    const { processor } = get()
    if (!processor) {
      return { ok: false, error: 'No active project' }
    }
    const result = processor.execute(rawCommand)
    if (result.ok) {
      set({ project: result.project })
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
      set({ project: result.project })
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
      set({ project: result.project })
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

  goHome: () => {
    set({ screen: 'start' })
  },

  removeRecentProject: (path) => {
    set((state) => ({
      recentProjects: state.recentProjects.filter((item) => item.path !== path)
    }))
  }
}))
