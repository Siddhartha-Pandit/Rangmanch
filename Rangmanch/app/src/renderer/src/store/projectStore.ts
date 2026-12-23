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
  recentProjects: RecentProjectItem[]
  createProject: (options: CreateProjectOptions) => Project
  dispatchCommand: (rawCommand: unknown) => CommandResult
  undo: () => CommandResult
  redo: () => CommandResult
  goHome: () => void
  removeRecentProject: (path: string) => void
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  screen: 'start',
  project: null,
  processor: null,
  recentProjects: [],

  createProject: (options) => {
    const project = createEmptyProject(options)
    const processor = new CommandProcessor(project)
    set({
      screen: 'studio',
      project,
      processor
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

  goHome: () => {
    set({ screen: 'start' })
  },

  removeRecentProject: (path) => {
    set((state) => ({
      recentProjects: state.recentProjects.filter((item) => item.path !== path)
    }))
  }
}))
