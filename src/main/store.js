// Minimal persisted UI preferences (JSON in the app's userData dir).
// Only lightweight display settings live here — never any credential/token data.
import { app } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const DEFAULTS = { showOverlay: true }

function file() {
  return join(app.getPath('userData'), 'settings.json')
}

export function readSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(readFileSync(file(), 'utf8')) }
  } catch {
    // Missing/corrupt file → fall back to defaults.
    return { ...DEFAULTS }
  }
}

export function writeSettings(patch) {
  const next = { ...readSettings(), ...patch }
  try {
    writeFileSync(file(), JSON.stringify(next, null, 2))
  } catch {
    // Persisting settings is best-effort; ignore write failures.
  }
  return next
}
