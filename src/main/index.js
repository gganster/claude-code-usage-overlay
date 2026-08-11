import { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage } from 'electron'
import { join } from 'node:path'
import { getUsage } from './usage.js'
import { SETTINGS_HTML } from './settings-html.js'
import { readSettings, writeSettings } from './store.js'
import { initUpdater, checkForUpdates, stopUpdater } from './updater.js'

const POLL_INTERVAL = 60 * 1000
const MARGIN = 16
const WIN_WIDTH = 300
const WIN_HEIGHT = 176

// Embedded tray icon (coral gauge ring) so no external asset is needed at runtime.
const TRAY_ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAJQSURBVFhH7VYhdBNBEK1EIpHISiSysg4E2aEKZF0rkh2qiKs8GYmsjERGRmJ43G7NycpKJLy/bPLu/s1eN6UO/nvzkpf8nZ2d+TO7R0f/8Qj88O51q3LSLmbnwbvL9F3lhHlPCmwaVVZR5S6q/LIsePczqNyEhXvL6x+NVuVlVFnzZhW2RdDs7yCE+bvToHJvOK82lIj9VqFV+cjODNtG7zbG7wO79e4L+58ETs5OYCkb3l2Hq7Pj0Zqrs+OosixqxLtrXmMCjiCmkQOV9ff57AXzGd3nD8+iSmOsRxDvmT9CQXAr5j0EtKjh5w4BMneP3Gq8aM28WlhBTIoSYhmQVe5r0j6FJNR+EN51zElAarjlgson5vUR57NXmID45P92SP9zFgwRm+nHEGIe0F28eR5VvhJ/azk2D2aVYdT3pVTh5KXe9661RDYK1mpJREUOt8wBrEz1zboH8h2y55iDCfWmKDfMASxlky15Dc8FM4DaEpSm5M7gZ7RG5YZ4DXNMx1YLpknnXcdcGCaotYb5ZndlZQ9Ps5idMw/IOhjM/DS+jVGb74ih39LjhdUdVL4xZwcEnIW7xKd1coDrj5a0OiXBEpiZrkpYHQM9MG+PUn2hD+Y+hPSS4toXNDIA+ngUAN56Rn+XgNHMm2cbq98C161na2vc7pDfj/Za7zbF2jPyo4Jnfd9Zl3sbLyDYCmN4xMsGMUO0vM8k8iXCA+Rww8kP3bwPtBjfZgdYU532KeQh1dQGgsyVrvK/Ru5t1L1Jg+vP8MJtt0SnPMmJ/yn8BmNIPo8qHqZPAAAAAElFTkSuQmCC'

let mainWindow = null
let settingsWindow = null
let tray = null
let pollTimer = null
let lastUsage = null
let polling = false
let showOverlay = true
let userMoved = false
let programmaticMove = false
let updateStatus = { state: 'idle', current: null }

function positionBottomRight(win) {
  const { workArea } = screen.getPrimaryDisplay()
  const [w, h] = win.getSize()
  const x = Math.round(workArea.x + workArea.width - w - MARGIN)
  const y = Math.round(workArea.y + workArea.height - h - MARGIN)
  // Guard so the 'moved' event fired by setPosition isn't mistaken for a user drag.
  programmaticMove = true
  win.setPosition(x, y, false)
  setTimeout(() => {
    programmaticMove = false
  }, 300)
}

function repositionIfNeeded() {
  if (mainWindow && !mainWindow.isDestroyed() && !userMoved) {
    positionBottomRight(mainWindow)
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: WIN_WIDTH,
    height: WIN_HEIGHT,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    focusable: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  // 'screen-saver' is the highest level that keeps the widget above most
  // fullscreen apps and the taskbar on Windows.
  mainWindow.setAlwaysOnTop(true, 'screen-saver')

  mainWindow.once('ready-to-show', () => {
    positionBottomRight(mainWindow)
    // showInactive() displays without stealing focus from the foreground app.
    mainWindow.showInactive()
  })

  // Remember a user drag so display changes don't snap the widget back.
  mainWindow.on('moved', () => {
    if (!programmaticMove) userMoved = true
  })

  // First fetch as soon as the renderer is ready to receive it.
  mainWindow.webContents.on('did-finish-load', () => {
    pollAndSend()
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

async function pollAndSend() {
  if (polling) return
  polling = true
  try {
    const usage = await getUsage()
    lastUsage = usage
    updateTray()
    if (usage.ok) {
      const five = usage.fiveHour.utilization ?? 'n/a'
      const seven = usage.sevenDay.utilization ?? 'n/a'
      console.log(`[usage] source=${usage.source} stale=${!!usage.stale} 5h=${five}% 7d=${seven}%`)
    } else {
      console.log(`[usage] FAILED err=${usage.error}`)
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('usage:update', usage)
    }
  } finally {
    polling = false
  }
}

// Compact reset countdown for the tray tooltip (mirrors the widget's format).
function formatTrayCountdown(resetsAt) {
  if (!resetsAt) return null
  const diff = resetsAt - Date.now()
  if (diff <= 0) return 'réinit.'
  const totalMin = Math.floor(diff / 60000)
  const days = Math.floor(totalMin / 1440)
  const hours = Math.floor((totalMin % 1440) / 60)
  const mins = totalMin % 60
  if (days > 0) return `${days}j ${hours}h`
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`
  return `${mins}m`
}

function trayTooltip(usage) {
  if (!usage || !usage.ok) return 'Claude Usage — données indisponibles'
  const line = (label, w) => {
    const pct = w && w.utilization != null ? `${w.utilization}%` : 'n/a'
    const reset = formatTrayCountdown(w && w.resetsAt)
    return reset ? `${label} : ${pct} · reset ${reset}` : `${label} : ${pct}`
  }
  return [
    'Claude Usage',
    line('Session (5 h)', usage.fiveHour),
    line('Semaine (7 j)', usage.sevenDay)
  ].join('\n')
}

function updateTray() {
  if (tray) tray.setToolTip(trayTooltip(lastUsage))
}

// Update dialogs are parented to a visible window so they inherit its
// always-on-top level — otherwise Windows leaves them blinking in the taskbar,
// since this app never holds the foreground.
function visibleWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed() && settingsWindow.isVisible()) {
    return settingsWindow
  }
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    return mainWindow
  }
  return null
}

// In tray-only mode nothing is on screen, so Settings is surfaced to host the
// dialog — it is also where the update status is shown.
function dialogParent() {
  const visible = visibleWindow()
  if (visible) return visible
  return new Promise((resolve) => {
    openSettings()
    const win = settingsWindow
    if (!win || win.isDestroyed()) return resolve(null)
    if (win.isVisible()) return resolve(win)
    const done = () => resolve(win.isDestroyed() ? null : win)
    win.once('show', done)
    setTimeout(done, 3000)
  })
}

// The Settings window mounts after a check may already have run, so the last
// status is kept and replayed on demand (same idea as 'usage:get').
function onUpdateStatus(status) {
  updateStatus = status
  console.log(`[update] ${status.state}${status.version ? ` v${status.version}` : ''}`)
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.webContents.send('updates:status', status)
  }
}

// Toggle the floating overlay while keeping the tray icon resident.
function setShowOverlay(value) {
  showOverlay = !!value
  writeSettings({ showOverlay })
  if (showOverlay) {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createWindow()
    } else {
      mainWindow.showInactive()
    }
  } else if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.hide()
  }
  if (tray) tray.setContextMenu(buildTrayMenu())
  return showOverlay
}

function openSettings() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show()
    settingsWindow.focus()
    return
  }
  settingsWindow = new BrowserWindow({
    width: 360,
    height: 330,
    frame: false,
    transparent: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  settingsWindow.once('ready-to-show', () => {
    settingsWindow.center()
    settingsWindow.show()
  })
  settingsWindow.on('closed', () => {
    settingsWindow = null
  })
  settingsWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(SETTINGS_HTML))
}

function getAutoLaunch() {
  return app.getLoginItemSettings().openAtLogin
}

function setAutoLaunch(enabled) {
  // On Windows this writes/removes the HKCU..\Run entry pointing at the app exe.
  app.setLoginItemSettings({ openAtLogin: enabled })
}

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    { label: 'Claude Usage Overlay', enabled: false },
    { type: 'separator' },
    { label: 'Réglages…', click: () => openSettings() },
    {
      label: 'Démarrer avec Windows',
      type: 'checkbox',
      checked: getAutoLaunch(),
      click: (item) => {
        setAutoLaunch(item.checked)
        if (tray) tray.setContextMenu(buildTrayMenu())
      }
    },
    {
      label: "Afficher l'overlay",
      type: 'checkbox',
      checked: showOverlay,
      click: (item) => setShowOverlay(item.checked)
    },
    { label: 'Rafraîchir maintenant', click: () => pollAndSend() },
    {
      label: 'Rechercher des mises à jour…',
      click: () => checkForUpdates({ silent: false })
    },
    {
      label: 'Recentrer en bas à droite',
      click: () => {
        userMoved = false
        setShowOverlay(true)
        if (mainWindow && !mainWindow.isDestroyed()) {
          positionBottomRight(mainWindow)
          mainWindow.showInactive()
        }
      }
    },
    { type: 'separator' },
    { label: 'Quitter', click: () => app.quit() }
  ])
}

function createTray() {
  tray = new Tray(nativeImage.createFromDataURL(TRAY_ICON))
  updateTray()
  tray.setContextMenu(buildTrayMenu())
  // Rebuild the menu on click so the checkbox mirrors the real login-item state.
  tray.on('click', () => tray.setContextMenu(buildTrayMenu()))
}

function startPolling() {
  stopPolling()
  pollTimer = setInterval(pollAndSend, POLL_INTERVAL)
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer)
  pollTimer = null
}

app.whenReady().then(() => {
  // Gated self-check: verify the auto-launch toggle writes/reads correctly, then exit.
  if (process.env.OVERLAY_CHECK === 'autostart') {
    const before = getAutoLaunch()
    setAutoLaunch(true)
    const afterEnable = getAutoLaunch()
    setAutoLaunch(false)
    const afterDisable = getAutoLaunch()
    console.log(`[check] autostart before=${before} afterEnable=${afterEnable} afterDisable=${afterDisable}`)
    app.quit()
    return
  }

  showOverlay = readSettings().showOverlay !== false

  if (showOverlay) createWindow()
  createTray()
  startPolling()
  initUpdater({ onStatus: onUpdateStatus, getParentWindow: dialogParent })

  // Gated self-check: run one update check immediately and report the outcome.
  if (process.env.OVERLAY_CHECK === 'updates') {
    checkForUpdates({ silent: false })
  }
  // With the overlay hidden there's no renderer 'did-finish-load' to trigger the
  // first fetch, so kick one off here to populate the tray tooltip.
  if (!showOverlay) pollAndSend()

  // Gated: auto-open the Settings window so it can be screenshotted.
  if (process.env.OVERLAY_OPENSETTINGS) {
    setTimeout(() => openSettings(), 1200)
  }

  screen.on('display-metrics-changed', repositionIfNeeded)
  screen.on('display-added', repositionIfNeeded)
  screen.on('display-removed', repositionIfNeeded)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Renderer pulls the last known value on mount to avoid a subscribe-vs-send race.
ipcMain.handle('usage:get', () => lastUsage)
ipcMain.handle('settings:get-autostart', () => getAutoLaunch())
ipcMain.handle('settings:set-autostart', (_event, value) => {
  setAutoLaunch(!!value)
  if (tray) tray.setContextMenu(buildTrayMenu())
  return getAutoLaunch()
})
ipcMain.handle('settings:get-show-overlay', () => showOverlay)
ipcMain.handle('settings:set-show-overlay', (_event, value) => setShowOverlay(value))
ipcMain.on('overlay:hide', () => setShowOverlay(false))
ipcMain.on('settings:open', () => openSettings())
ipcMain.on('settings:close', () => {
  if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.close()
})
ipcMain.handle('app:get-version', () => app.getVersion())
ipcMain.handle('updates:get-status', () => updateStatus)
ipcMain.on('updates:check', () => checkForUpdates({ silent: false }))
ipcMain.on('usage:refresh', () => pollAndSend())
ipcMain.on('app:quit', () => app.quit())
ipcMain.on('overlay:set-ignore-mouse-events', (event, ignore, opts) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (win) win.setIgnoreMouseEvents(ignore, opts)
})

// Tray-resident app: keep running with no visible windows so the tray tooltip
// stays live even when the overlay is hidden. Quit is explicit (tray "Quitter").
app.on('window-all-closed', () => {})
app.on('before-quit', () => {
  stopPolling()
  stopUpdater()
})
