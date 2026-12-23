import { contextBridge } from 'electron'

export interface RangmanchBridge {
  appName: string
  platform: NodeJS.Platform
}

const api: RangmanchBridge = {
  appName: 'Rangmanch',
  platform: process.platform
}

contextBridge.exposeInMainWorld('rangmanch', api)
