import { app, BrowserWindow, dialog, ipcMain, Menu, safeStorage, session } from 'electron'
import { join } from 'path'
import type { Project } from '../shared/schema'
import { ProjectExporter, type ExportFormat } from './export/exporter'
import { RangmanchMcpServer } from './mcp/server'
import { McpTokenStore } from './mcp/tokens'
import { LocalProjectStorage, readRgmFile, writeRgmFileAtomic } from './rgm/storage'
import { LocalSettingsStore, type AppSettings } from './settings'

const isDev = Boolean(process.env['ELECTRON_RENDERER_URL'])

let mainWindowRef: BrowserWindow | null = null
let pendingOpenPath: string | null = null

function extractRgmArg(argv: string[]): string | null {
  for (const arg of argv) {
    if (arg.toLowerCase().endsWith('.rgm')) {
      return arg
    }
  }
  return null
}

pendingOpenPath = extractRgmArg(process.argv.slice(1))

function setupSecurityHeaders(): void {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const scriptSrc = isDev ? "'self' 'unsafe-inline'" : "'self'"
    const connectSrc = isDev ? "'self' ws://localhost:*" : "'self'"
    const csp = [
      `default-src 'self'`,
      `script-src ${scriptSrc}`,
      `style-src 'self' 'unsafe-inline'`,
      `img-src 'self' data: blob:`,
      `font-src 'self' data:`,
      `connect-src ${connectSrc}`,
      `object-src 'none'`,
      `base-uri 'self'`
    ].join('; ')

    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp]
      }
    })
  })
}

export function createMainWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 760,
    minHeight: 540,
    show: false,
    title: 'Rangmanch',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow.show()
    if (pendingOpenPath) {
      mainWindow.webContents.send('rgm:open-file', pendingOpenPath)
      pendingOpenPath = null
    }
  })

  mainWindow.webContents.setWindowOpenHandler(() => {
    return { action: 'deny' }
  })

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindowRef = mainWindow
  return mainWindow
}

function buildAppMenu(theme: 'system' | 'light' | 'dark' = 'system', autoSave = true): void {
  const sendAction = (action: string): void => {
    mainWindowRef?.webContents.send('menu:action', action)
  }

  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'File',
      submenu: [
        { label: 'New project...', accelerator: 'CmdOrCtrl+N', click: () => sendAction('file:new') },
        { label: 'Open project...', accelerator: 'CmdOrCtrl+O', click: () => sendAction('file:open') },
        { type: 'separator' },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => sendAction('file:save') },
        { label: 'Save as...', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendAction('file:save-as') },
        {
          label: 'Auto-save',
          type: 'checkbox',
          checked: autoSave,
          click: () => sendAction('file:autosave-toggle')
        },
        { type: 'separator' },
        { label: 'Import media...', accelerator: 'CmdOrCtrl+I', click: () => sendAction('file:import') },
        { label: 'Export...', accelerator: 'CmdOrCtrl+E', click: () => sendAction('file:export') },
        { type: 'separator' },
        {
          label: 'Theme',
          submenu: [
            {
              label: 'System',
              type: 'radio',
              checked: theme === 'system',
              click: () => sendAction('theme:system')
            },
            {
              label: 'Light',
              type: 'radio',
              checked: theme === 'light',
              click: () => sendAction('theme:light')
            },
            {
              label: 'Dark',
              type: 'radio',
              checked: theme === 'dark',
              click: () => sendAction('theme:dark')
            }
          ]
        },
        { label: 'Settings...', click: () => sendAction('file:settings') },
        { label: 'Start screen', click: () => sendAction('file:home') },
        { type: 'separator' },
        { role: process.platform === 'darwin' ? 'close' : 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'delete' },
        { type: 'separator' },
        {
          label: 'Select All',
          accelerator: 'CmdOrCtrl+A',
          click: () => sendAction('edit:select-all')
        }
      ]
    },
    { role: 'viewMenu' },
    { role: 'windowMenu' }
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function registerIpcHandlers(storage: LocalProjectStorage): void {
  const saveToPath = (
    project: Project,
    targetPath: string
  ):
    | { ok: true; filePath: string; recent: ReturnType<LocalProjectStorage['getRecent']> }
    | { ok: false; error: string } => {
    const res = writeRgmFileAtomic(targetPath, project, app.getVersion())
    if (!res.ok) {
      return res
    }
    const recent = storage.recordRecent(targetPath, project)
    storage.clearAutosave(project.id)
    return { ok: true, filePath: targetPath, recent }
  }

  ipcMain.handle('rgm:choose-save-path', async (_event, defaultName: string) => {
    const result = await dialog.showSaveDialog({
      title: 'Choose Project Save Location',
      defaultPath: `${defaultName || 'Untitled'}.rgm`,
      filters: [{ name: 'Rangmanch Project', extensions: ['rgm'] }]
    })
    if (result.canceled || !result.filePath) {
      return { canceled: true, filePath: null }
    }
    const targetPath = result.filePath.toLowerCase().endsWith('.rgm')
      ? result.filePath
      : `${result.filePath}.rgm`
    return { canceled: false, filePath: targetPath }
  })

  ipcMain.handle(
    'rgm:save',
    async (_event, project: Project, filePath: string | null, forceSaveAs = false) => {
      let targetPath = forceSaveAs ? null : filePath
      if (!targetPath) {
        const result = await dialog.showSaveDialog({
          title: 'Save Rangmanch Project',
          defaultPath: `${project.name}.rgm`,
          filters: [{ name: 'Rangmanch Project', extensions: ['rgm'] }]
        })
        if (result.canceled || !result.filePath) {
          return { ok: false, canceled: true }
        }
        targetPath = result.filePath.toLowerCase().endsWith('.rgm')
          ? result.filePath
          : `${result.filePath}.rgm`
      }
      return saveToPath(project, targetPath)
    }
  )

  ipcMain.handle('rgm:open-dialog', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Open Rangmanch Project',
      properties: ['openFile'],
      filters: [{ name: 'Rangmanch Project', extensions: ['rgm'] }]
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, canceled: true }
    }
    const filePath = result.filePaths[0]!
    const readRes = readRgmFile(filePath)
    if (!readRes.ok) {
      return readRes
    }
    const recent = storage.recordRecent(filePath, readRes.project)
    return { ok: true, project: readRes.project, filePath, recent }
  })

  ipcMain.handle('rgm:open-path', async (_event, filePath: string) => {
    const readRes = readRgmFile(filePath)
    if (!readRes.ok) {
      return readRes
    }
    const recent = storage.recordRecent(filePath, readRes.project)
    return { ok: true, project: readRes.project, filePath, recent }
  })

  ipcMain.handle('rgm:recent-list', async () => storage.getRecent())
  ipcMain.handle('rgm:recent-remove', async (_event, filePath: string) =>
    storage.removeRecent(filePath)
  )

  ipcMain.handle(
    'rgm:autosave-write',
    async (_event, project: Project, filePath: string | null, savedAt: string | null) =>
      storage.writeAutosave(project, filePath, savedAt)
  )
  ipcMain.handle('rgm:autosave-list', async () => storage.listAutosaves())
  ipcMain.handle('rgm:autosave-restore', async (_event, projectId: string) =>
    storage.restoreAutosave(projectId)
  )
  ipcMain.handle('rgm:autosave-clear', async (_event, projectId: string) => {
    storage.clearAutosave(projectId)
    return { ok: true }
  })

  const mimeForExt = (ext: string): string => {
    switch (ext) {
      case '.png':
        return 'image/png'
      case '.jpg':
      case '.jpeg':
        return 'image/jpeg'
      case '.webp':
        return 'image/webp'
      case '.svg':
        return 'image/svg+xml'
      case '.mp4':
        return 'video/mp4'
      case '.webm':
        return 'video/webm'
      case '.mov':
        return 'video/quicktime'
      case '.mp3':
        return 'audio/mpeg'
      case '.wav':
        return 'audio/wav'
      case '.m4a':
        return 'audio/mp4'
      default:
        return 'application/octet-stream'
    }
  }

  ipcMain.handle('media:import-dialog', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Import Media',
      properties: ['openFile'],
      filters: [
        {
          name: 'Media Files',
          extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg', 'mp4', 'webm', 'mov', 'mp3', 'wav', 'm4a']
        }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, canceled: true }
    }
    const { importMediaFromFile } = await import('./media/importer')
    const imported = importMediaFromFile(result.filePaths[0]!)
    if (!imported.ok) {
      return imported
    }
    return {
      ok: true,
      asset: imported.asset,
      dataUrl: `data:${mimeForExt(imported.ext)};base64,${Buffer.from(imported.bytes).toString('base64')}`,
      warning: imported.warning
    }
  })

  ipcMain.handle('media:import-path', async (_event, filePath: string) => {
    const { importMediaFromFile } = await import('./media/importer')
    const imported = importMediaFromFile(filePath)
    if (!imported.ok) {
      return imported
    }
    return {
      ok: true,
      asset: imported.asset,
      dataUrl: `data:${mimeForExt(imported.ext)};base64,${Buffer.from(imported.bytes).toString('base64')}`,
      warning: imported.warning
    }
  })

  const exporter = new ProjectExporter()
  ipcMain.handle(
    'export:run',
    async (
      event,
      params: {
        project: Project
        format: ExportFormat
        width: number
        height: number
        startFrame: number
        endFrame: number
        framePngDataUrls: string[]
      }
    ) => {
      const extMap: Record<ExportFormat, { name: string; ext: string }> = {
        mp4: { name: 'MP4 Video', ext: 'mp4' },
        gif: { name: 'Animated GIF', ext: 'gif' },
        'png-sequence': { name: 'PNG Sequence (folder)', ext: 'png' },
        png: { name: 'PNG Image', ext: 'png' },
        svg: { name: 'SVG Vector', ext: 'svg' }
      }
      const meta = extMap[params.format]
      const saveResult = await dialog.showSaveDialog({
        title: `Export ${meta.name}`,
        defaultPath: `${params.project.name}.${meta.ext}`,
        filters: [{ name: meta.name, extensions: [meta.ext] }]
      })
      if (saveResult.canceled || !saveResult.filePath) {
        return { ok: false, canceled: true }
      }

      return exporter.export(
        {
          ...params,
          outputPath: saveResult.filePath
        },
        (percent) => {
          event.sender.send('export:progress', percent)
        }
      )
    }
  )

  ipcMain.handle('export:cancel', async () => {
    exporter.cancel()
    return { ok: true }
  })

  // MCP Server (off by default, 127.0.0.1 only)
  const tokenStore = new McpTokenStore(app.getPath('userData'), safeStorage)
  let pendingApprovalResolver: ((allowed: boolean) => void) | null = null
  const pendingToolResolvers = new Map<
    string,
    { resolve: (val: unknown) => void; reject: (err: Error) => void }
  >()

  const mcpServer = new RangmanchMcpServer(tokenStore.getOrCreateToken(), {
    onApprovalNeeded: async (clientInfo) => {
      if (!mainWindowRef) return false
      mainWindowRef.webContents.send('mcp:approval-request', clientInfo)
      return new Promise<boolean>((resolve) => {
        pendingApprovalResolver = resolve
      })
    },
    onExecuteTool: async (name, args) => {
      if (!mainWindowRef) throw new Error('Main window not available')
      const reqId = `${Date.now()}-${Math.random()}`
      return new Promise((resolve, reject) => {
        pendingToolResolvers.set(reqId, { resolve, reject })
        mainWindowRef!.webContents.send('mcp:tool-call', { reqId, name, args })
      })
    },
    onLog: (entry) => {
      mainWindowRef?.webContents.send('mcp:log', entry)
    }
  })

  ipcMain.handle('mcp:status', async () => ({
    running: mcpServer.isRunning(),
    address: mcpServer.getAddress(),
    token: tokenStore.getOrCreateToken()
  }))

  ipcMain.handle('mcp:toggle', async (_event, enabled: boolean) => {
    if (enabled) {
      const address = await mcpServer.start(0)
      return { running: true, address, token: tokenStore.getOrCreateToken() }
    }
    await mcpServer.stop()
    return { running: false, address: null, token: tokenStore.getOrCreateToken() }
  })

  ipcMain.handle('mcp:rotate-token', async () => {
    const nextToken = tokenStore.rotateToken()
    mcpServer.setToken(nextToken)
    return { token: nextToken }
  })

  ipcMain.handle('mcp:approval-reply', async (_event, allowed: boolean) => {
    pendingApprovalResolver?.(allowed)
    pendingApprovalResolver = null
    return { ok: true }
  })

  ipcMain.handle(
    'mcp:tool-result',
    async (_event, reqId: string, result: { ok: boolean; data?: unknown; error?: string }) => {
      const pending = pendingToolResolvers.get(reqId)
      if (!pending) return
      pendingToolResolvers.delete(reqId)
      if (result.ok) pending.resolve(result.data)
      else pending.reject(new Error(result.error ?? 'Tool failed'))
    }
  )

  ipcMain.handle('mcp:pause', async (_event, paused: boolean) => {
    mcpServer.setPaused(paused)
    return { ok: true }
  })

  ipcMain.handle('mcp:stop-ai', async () => {
    mcpServer.stopAiWork()
    return { ok: true }
  })

  ipcMain.handle('mcp:resume-ai', async () => {
    mcpServer.resumeAiWork()
    return { ok: true }
  })

  ipcMain.handle('mcp:disconnect', async () => {
    mcpServer.disconnectAll()
    await mcpServer.stop()
    return { ok: true }
  })

  const settingsStore = new LocalSettingsStore(app.getPath('userData'))
  ipcMain.handle('settings:get', async () => settingsStore.load())
  ipcMain.handle('settings:save', async (_event, partial: Partial<AppSettings>) =>
    settingsStore.save(partial)
  )
  ipcMain.handle(
    'menu:sync',
    async (_event, state: { theme: 'system' | 'light' | 'dark'; autoSave: boolean }) => {
      buildAppMenu(state.theme, state.autoSave)
      return { ok: true }
    }
  )
}

app.on('open-file', (event, filePath) => {
  event.preventDefault()
  if (mainWindowRef) {
    mainWindowRef.webContents.send('rgm:open-file', filePath)
  } else {
    pendingOpenPath = filePath
  }
})

app.whenReady().then(() => {
  setupSecurityHeaders()
  const storage = new LocalProjectStorage(app.getPath('userData'))
  registerIpcHandlers(storage)
  buildAppMenu()
  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
