// Auto-update backed by the repo's GitHub Releases. The repo is public, so no
// token is needed at runtime: electron-updater reads the latest.yml published
// next to the installer by the release workflow.
import { app, dialog } from 'electron'
import { autoUpdater } from 'electron-updater'

const FIRST_CHECK_DELAY = 10 * 1000
const CHECK_INTERVAL = 6 * 60 * 60 * 1000

// Nothing is downloaded before the user says so — the update is *offered*.
autoUpdater.autoDownload = false
// A declined update still lands on the next quit rather than being lost.
autoUpdater.autoInstallOnAppQuit = true

let notify = () => {}
// The app never holds focus, and Windows refuses to bring a parentless dialog to
// the front: it just blinks in the taskbar. Attaching it to one of the app's
// always-on-top windows is what actually makes the offer visible.
let parentWindow = () => null
let timer = null
let busy = false
let manual = false
// Version the user turned down, so the 6-hourly check stops re-asking for it.
let declined = null

function emit(state, extra) {
  notify({ state, current: app.getVersion(), ...extra })
}

async function ask(options) {
  const parent = await parentWindow()
  return parent ? dialog.showMessageBox(parent, options) : dialog.showMessageBox(options)
}

function install() {
  // The app is tray-resident and swallows 'window-all-closed', which would keep
  // it alive and prevent the installer from replacing the binaries.
  app.removeAllListeners('window-all-closed')
  setImmediate(() => autoUpdater.quitAndInstall(true, true))
}

autoUpdater.on('update-available', async (info) => {
  emit('available', { version: info.version })
  if (!manual && declined === info.version) {
    busy = false
    return
  }
  const { response } = await ask({
    type: 'info',
    buttons: ['Télécharger', 'Plus tard'],
    defaultId: 0,
    cancelId: 1,
    title: 'Mise à jour disponible',
    message: `Claude Usage Overlay ${info.version} est disponible.`,
    detail: `Version installée : ${app.getVersion()}\n\nTélécharger la mise à jour maintenant ?`
  })
  if (response !== 0) {
    declined = info.version
    busy = false
    emit('declined', { version: info.version })
    return
  }
  emit('downloading', { version: info.version, percent: 0 })
  autoUpdater.downloadUpdate().catch((err) => {
    busy = false
    emit('error', { message: String(err && err.message ? err.message : err) })
  })
})

autoUpdater.on('update-not-available', () => {
  busy = false
  emit('up-to-date')
  if (manual) {
    ask({
      type: 'info',
      buttons: ['OK'],
      title: 'Mises à jour',
      message: 'Aucune mise à jour disponible.',
      detail: `Claude Usage Overlay ${app.getVersion()} est la dernière version.`
    })
  }
})

autoUpdater.on('download-progress', (progress) => {
  emit('downloading', { percent: Math.round(progress.percent) })
})

autoUpdater.on('update-downloaded', async (info) => {
  busy = false
  emit('downloaded', { version: info.version })
  const { response } = await ask({
    type: 'info',
    buttons: ['Redémarrer maintenant', 'Plus tard'],
    defaultId: 0,
    cancelId: 1,
    title: 'Mise à jour prête',
    message: `Claude Usage Overlay ${info.version} a été téléchargée.`,
    detail: "Redémarrer pour l'installer ? Sinon elle s'installera à la prochaine fermeture de l'application."
  })
  if (response === 0) install()
})

autoUpdater.on('error', (err) => {
  busy = false
  const message = String(err && err.message ? err.message : err)
  // Network hiccups are expected on a background check — never interrupt for them.
  console.log(`[update] error: ${message}`)
  emit('error', { message })
  if (manual) {
    ask({
      type: 'error',
      buttons: ['OK'],
      title: 'Mises à jour',
      message: 'Impossible de vérifier les mises à jour.',
      detail: message
    })
  }
})

// `silent: false` marks a user-initiated check: it also reports "up to date"
// and surfaces errors, which a background check keeps quiet about.
export function checkForUpdates({ silent = true } = {}) {
  if (!app.isPackaged) {
    emit('dev')
    if (!silent) {
      ask({
        type: 'info',
        buttons: ['OK'],
        title: 'Mises à jour',
        message: "Vérification indisponible en développement.",
        detail: "Les mises à jour ne sont recherchées que depuis l'application installée."
      })
    }
    return
  }
  if (busy) return
  busy = true
  manual = !silent
  emit('checking')
  autoUpdater.checkForUpdates().catch((err) => {
    // The 'error' handler above normally clears this, but a rejection that never
    // emits would otherwise wedge `busy` and kill every later check.
    busy = false
    console.log(`[update] check failed: ${err && err.message ? err.message : err}`)
  })
}

export function initUpdater({ onStatus, getParentWindow } = {}) {
  if (onStatus) notify = onStatus
  if (getParentWindow) parentWindow = getParentWindow
  if (!app.isPackaged) {
    console.log('[update] disabled (development build)')
    return
  }
  setTimeout(() => checkForUpdates({ silent: true }), FIRST_CHECK_DELAY)
  if (timer) clearInterval(timer)
  timer = setInterval(() => checkForUpdates({ silent: true }), CHECK_INTERVAL)
}

export function stopUpdater() {
  if (timer) clearInterval(timer)
  timer = null
}
