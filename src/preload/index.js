import { contextBridge, ipcRenderer } from 'electron'

const api = {
  onUsageUpdate: (callback) => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('usage:update', listener)
    return () => ipcRenderer.removeListener('usage:update', listener)
  },
  getUsage: () => ipcRenderer.invoke('usage:get'),
  refresh: () => ipcRenderer.send('usage:refresh'),
  quit: () => ipcRenderer.send('app:quit'),
  hideOverlay: () => ipcRenderer.send('overlay:hide'),
  setIgnoreMouse: (ignore, opts) => ipcRenderer.send('overlay:set-ignore-mouse-events', ignore, opts),
  // Settings window
  getAutoStart: () => ipcRenderer.invoke('settings:get-autostart'),
  setAutoStart: (value) => ipcRenderer.invoke('settings:set-autostart', value),
  getShowOverlay: () => ipcRenderer.invoke('settings:get-show-overlay'),
  setShowOverlay: (value) => ipcRenderer.invoke('settings:set-show-overlay', value),
  openSettings: () => ipcRenderer.send('settings:open'),
  closeSettings: () => ipcRenderer.send('settings:close')
}

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('overlay', api)
} else {
  // Fallback if context isolation is ever disabled.
  window.overlay = api
}
