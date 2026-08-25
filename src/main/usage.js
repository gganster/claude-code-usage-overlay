import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const CLAUDE_DIR = join(homedir(), '.claude')
const CREDENTIALS_FILE = join(CLAUDE_DIR, '.credentials.json')
const CACHE_FILE = join(CLAUDE_DIR, 'scripts', 'statusline', 'data', 'usage-limits-cache.json')
const PAYLOAD_FILE = join(CLAUDE_DIR, 'scripts', 'statusline', 'data', 'last_payload.txt')

const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage'
const CC_VERSION = '2.1.201'
const STALE_MS = 2 * 60 * 1000
// Window lengths live here, next to the API shape they describe: the endpoint only
// reports when a window resets, so its start — and therefore how far along it is —
// can only be derived from a length. The renderer must not have to guess it.
const FIVE_HOUR_MS = 5 * 60 * 60 * 1000
const SEVEN_DAY_MS = 7 * 24 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 10 * 1000

function toEpochMs(value) {
  if (value == null) return null
  if (typeof value === 'number') return value < 1e12 ? value * 1000 : value
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? null : parsed
}

// Returns null utilization/remaining when the raw value is absent, so the UI can
// show "indisponible" instead of a misleading full-quota bar for missing data.
function normWindow(utilRaw, resetsAt, windowMs) {
  const num = Number(utilRaw)
  if (utilRaw == null || Number.isNaN(num)) {
    return { utilization: null, remaining: null, resetsAt: toEpochMs(resetsAt), windowMs }
  }
  const utilization = Math.max(0, Math.min(100, Math.round(num)))
  return { utilization, remaining: 100 - utilization, resetsAt: toEpochMs(resetsAt), windowMs }
}

// Read-only. Errors are mapped to coarse codes so no file content (which may embed
// the OAuth token) or absolute path ever reaches logs or the renderer.
async function readCredentials() {
  let raw
  try {
    raw = await readFile(CREDENTIALS_FILE, 'utf8')
  } catch (err) {
    throw new Error(`creds-read-${err.code || 'error'}`)
  }
  try {
    const json = JSON.parse(raw)
    return json.claudeAiOauth || {}
  } catch {
    throw new Error('creds-parse')
  }
}

// 1. Primary source: live OAuth usage endpoint (exactly what /usage shows).
async function fetchFromApi() {
  const creds = await readCredentials()
  const token = creds.accessToken
  if (!token) throw new Error('no-token')
  if (creds.expiresAt && creds.expiresAt < Date.now()) throw new Error('token-expired')

  const res = await fetch(USAGE_URL, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${token}`,
      'anthropic-beta': 'oauth-2025-04-20',
      'Content-Type': 'application/json',
      Accept: 'application/json, text/plain, */*',
      'User-Agent': `claude-code/${CC_VERSION}`
    }
  })
  if (!res.ok) throw new Error(`api-${res.status}`)

  let data
  try {
    data = await res.json()
  } catch {
    throw new Error('api-parse')
  }
  const five = data.five_hour || {}
  const seven = data.seven_day || {}
  return {
    ok: true,
    source: 'api',
    stale: false,
    fetchedAt: Date.now(),
    fiveHour: normWindow(five.utilization, five.resets_at, FIVE_HOUR_MS),
    sevenDay: normWindow(seven.utilization, seven.resets_at, SEVEN_DAY_MS)
  }
}

// 2. Fallback: statusline cache file (<=60s fresh when Claude Code is running).
async function fetchFromCache() {
  let raw
  try {
    raw = await readFile(CACHE_FILE, 'utf8')
  } catch (err) {
    throw new Error(`read-${err.code || 'error'}`)
  }
  let json
  try {
    json = JSON.parse(raw)
  } catch {
    throw new Error('parse')
  }
  const d = json.data || {}
  const five = d.five_hour || {}
  const seven = d.seven_day || {}
  const ts = json.timestamp || null
  return {
    ok: true,
    source: 'cache',
    stale: ts ? Date.now() - ts > STALE_MS : true,
    fetchedAt: ts || Date.now(),
    fiveHour: normWindow(five.utilization, five.resets_at, FIVE_HOUR_MS),
    sevenDay: normWindow(seven.utilization, seven.resets_at, SEVEN_DAY_MS)
  }
}

// 3. Last resort: raw statusLine stdin payload dumped by the user's statusline tool.
async function fetchFromPayload() {
  let raw
  try {
    raw = await readFile(PAYLOAD_FILE, 'utf8')
  } catch (err) {
    throw new Error(`read-${err.code || 'error'}`)
  }
  let json
  try {
    json = JSON.parse(raw)
  } catch {
    throw new Error('parse')
  }
  const rl = json.rate_limits || {}
  const five = rl.five_hour || {}
  const seven = rl.seven_day || {}
  return {
    ok: true,
    source: 'payload',
    stale: true,
    fetchedAt: Date.now(),
    fiveHour: normWindow(five.used_percentage, five.resets_at, FIVE_HOUR_MS),
    sevenDay: normWindow(seven.used_percentage, seven.resets_at, SEVEN_DAY_MS)
  }
}

export async function getUsage() {
  const errors = []
  const sources = [
    ['api', fetchFromApi],
    ['cache', fetchFromCache],
    ['payload', fetchFromPayload]
  ]
  for (const [name, fn] of sources) {
    try {
      const result = await fn()
      if (result && result.ok) return result
    } catch (err) {
      // err.message is a coarse code by construction (see readCredentials / read-*/parse).
      errors.push(`${name}:${err.message}`)
    }
  }
  return { ok: false, source: 'none', fetchedAt: Date.now(), error: errors.join(' | ') }
}
