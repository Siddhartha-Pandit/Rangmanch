import { contextBridge, ipcRenderer } from 'electron'
import type { ExportFormat } from '../main/export/exporter'
import type { McpActionLogEntry } from '../main/mcp/server'
import type { AutosaveMeta, RecentFileEntry } from '../main/rgm/storage'
import type { AppSettings } from '../main/settings'
import type { Asset, Project } from '../shared/schema'

export type ImportMediaResponse =
  | { ok: true; asset: Asset; dataUrl: string; warning?: string }
  | { ok: false; canceled?: boolean; error?: string }

export type SaveProjectResponse =
  | { ok: true; filePath: string; recent: RecentFileEntry[] }
  | { ok: false; canceled?: boolean; error?: string }

export type OpenProjectResponse =
  | { ok: true; project: Project; filePath: string; recent: RecentFileEntry[] }
  | { ok: false; canceled?: boolean; error?: string }

export type RestoreAutosaveResponse =
  | { ok: true; project: Project; filePath: string | null }
  | { ok: false; error: string }

export interface RangmanchBridge {
  appName: string
  platform: NodeJS.Platform
  chooseSavePath: (defaultName: string) => Promise<{ canceled: boolean; filePath: string | null }>
  saveProject: (
    project: Project,
    filePath: string | null,
    forceSaveAs?: boolean
  ) => Promise<SaveProjectResponse>
  openProjectDialog: () => Promise<OpenProjectResponse>
  openProjectPath: (filePath: string) => Promise<OpenProjectResponse>
  getRecentProjects: () => Promise<RecentFileEntry[]>
  removeRecentProject: (filePath: string) => Promise<RecentFileEntry[]>
  writeAutosave: (
    project: Project,
    filePath: string | null,
    savedAt: string | null
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  listAutosaves: () => Promise<AutosaveMeta[]>
  restoreAutosave: (projectId: string) => Promise<RestoreAutosaveResponse>
  clearAutosave: (projectId: string) => Promise<{ ok: true }>
  importMediaDialog: () => Promise<ImportMediaResponse>
  importMediaPath: (filePath: string) => Promise<ImportMediaResponse>
  exportProject: (params: {
    project: Project
    format: ExportFormat
    width: number
    height: number
    startFrame: number
    endFrame: number
    framePngDataUrls: string[]
  }) => Promise<{ ok: true; outputPath: string } | { ok: false; canceled?: boolean; error?: string }>
  cancelExport: () => Promise<{ ok: true }>
  onExportProgress: (callback: (percent: number) => void) => () => void
  getMcpStatus: () => Promise<{ running: boolean; address: string | null; token: string }>
  toggleMcp: (enabled: boolean) => Promise<{ running: boolean; address: string | null; token: string }>
  rotateMcpToken: () => Promise<{ token: string }>
  replyMcpApproval: (allowed: boolean) => Promise<{ ok: true }>
  sendMcpToolResult: (
    reqId: string,
    result: { ok: boolean; data?: unknown; error?: string }
  ) => Promise<void>
  setMcpPaused: (paused: boolean) => Promise<{ ok: true }>
  stopMcpAi: () => Promise<{ ok: true }>
  resumeMcpAi: () => Promise<{ ok: true }>
  disconnectMcp: () => Promise<{ ok: true }>
  getSettings: () => Promise<AppSettings>
  saveSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>
  syncMenuState: (state: { theme: 'system' | 'light' | 'dark'; autoSave: boolean }) => Promise<{ ok: true }>
  onMenuAction: (callback: (action: string) => void) => () => void
  onMcpApprovalRequest: (callback: (clientInfo: string) => void) => () => void
  onMcpToolCall: (
    callback: (req: { reqId: string; name: string; args: Record<string, unknown> }) => void
  ) => () => void
  onMcpLog: (callback: (entry: McpActionLogEntry) => void) => () => void
  onOpenRgmFile: (callback: (filePath: string) => void) => () => void
}

const api: RangmanchBridge = {
  appName: 'Rangmanch',
  platform: process.platform,
  chooseSavePath: (defaultName) => ipcRenderer.invoke('rgm:choose-save-path', defaultName),
  saveProject: (project, filePath, forceSaveAs = false) =>
    ipcRenderer.invoke('rgm:save', project, filePath, forceSaveAs),
  openProjectDialog: () => ipcRenderer.invoke('rgm:open-dialog'),
  openProjectPath: (filePath) => ipcRenderer.invoke('rgm:open-path', filePath),
  getRecentProjects: () => ipcRenderer.invoke('rgm:recent-list'),
  removeRecentProject: (filePath) => ipcRenderer.invoke('rgm:recent-remove', filePath),
  writeAutosave: (project, filePath, savedAt) =>
    ipcRenderer.invoke('rgm:autosave-write', project, filePath, savedAt),
  listAutosaves: () => ipcRenderer.invoke('rgm:autosave-list'),
  restoreAutosave: (projectId) => ipcRenderer.invoke('rgm:autosave-restore', projectId),
  clearAutosave: (projectId) => ipcRenderer.invoke('rgm:autosave-clear', projectId),
  importMediaDialog: () => ipcRenderer.invoke('media:import-dialog'),
  importMediaPath: (filePath) => ipcRenderer.invoke('media:import-path', filePath),
  exportProject: (params) => ipcRenderer.invoke('export:run', params),
  cancelExport: () => ipcRenderer.invoke('export:cancel'),
  onExportProgress: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, percent: number): void => {
      callback(percent)
    }
    ipcRenderer.on('export:progress', listener)
    return () => ipcRenderer.removeListener('export:progress', listener)
  },
  getMcpStatus: () => ipcRenderer.invoke('mcp:status'),
  toggleMcp: (enabled) => ipcRenderer.invoke('mcp:toggle', enabled),
  rotateMcpToken: () => ipcRenderer.invoke('mcp:rotate-token'),
  replyMcpApproval: (allowed) => ipcRenderer.invoke('mcp:approval-reply', allowed),
  sendMcpToolResult: (reqId, result) => ipcRenderer.invoke('mcp:tool-result', reqId, result),
  setMcpPaused: (paused) => ipcRenderer.invoke('mcp:pause', paused),
  stopMcpAi: () => ipcRenderer.invoke('mcp:stop-ai'),
  resumeMcpAi: () => ipcRenderer.invoke('mcp:resume-ai'),
  disconnectMcp: () => ipcRenderer.invoke('mcp:disconnect'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial) => ipcRenderer.invoke('settings:save', partial),
  syncMenuState: (state) => ipcRenderer.invoke('menu:sync', state),
  onMenuAction: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, action: string): void => {
      callback(action)
    }
    ipcRenderer.on('menu:action', listener)
    return () => ipcRenderer.removeListener('menu:action', listener)
  },
  onMcpApprovalRequest: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, clientInfo: string): void => {
      callback(clientInfo)
    }
    ipcRenderer.on('mcp:approval-request', listener)
    return () => ipcRenderer.removeListener('mcp:approval-request', listener)
  },
  onMcpToolCall: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      req: { reqId: string; name: string; args: Record<string, unknown> }
    ): void => {
      callback(req)
    }
    ipcRenderer.on('mcp:tool-call', listener)
    return () => ipcRenderer.removeListener('mcp:tool-call', listener)
  },
  onMcpLog: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, entry: McpActionLogEntry): void => {
      callback(entry)
    }
    ipcRenderer.on('mcp:log', listener)
    return () => ipcRenderer.removeListener('mcp:log', listener)
  },
  onOpenRgmFile: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, filePath: string): void => {
      callback(filePath)
    }
    ipcRenderer.on('rgm:open-file', listener)
    return () => {
      ipcRenderer.removeListener('rgm:open-file', listener)
    }
  }
}

contextBridge.exposeInMainWorld('rangmanch', api)
