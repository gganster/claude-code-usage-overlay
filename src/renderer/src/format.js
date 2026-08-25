export function formatCountdown(resetsAt) {
  if (!resetsAt) return '—'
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

export function colorForConsumed(utilization) {
  const u = typeof utilization === 'number' ? utilization : 0
  if (u >= 90) return { from: '#f87171', to: '#ef4444', glow: 'rgba(248,113,113,0.45)' }
  if (u >= 70) return { from: '#fbbf24', to: '#f59e0b', glow: 'rgba(251,191,36,0.40)' }
  return { from: '#34d399', to: '#10b981', glow: 'rgba(52,211,153,0.40)' }
}

export function formatAgo(fetchedAt) {
  if (!fetchedAt) return ''
  const s = Math.max(0, Math.round((Date.now() - fetchedAt) / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}min`
  return `${Math.floor(m / 60)}h`
}

const CLOCK_SKEW_MS = 2 * 60 * 1000

// How far the quota window has run at instant `at`. Deliberately null rather than a
// clamped 0/100 whenever the inputs stop describing a live window: a marker is a claim
// about the user's pace, and the same rule normWindow applies to a missing utilization
// applies here — show nothing rather than something plausible and false.
export function timeProgress(resetsAt, windowMs, at) {
  if (!resetsAt || !windowMs || !at) return null
  const remaining = resetsAt - at
  // Already reset: the reading describes a window that is over, not one that is 100 % done.
  if (remaining <= 0) return null
  // Longer than the window we assumed, beyond any plausible clock skew — the fixed length
  // this derivation rests on is wrong for that window, so it has nothing to say.
  if (remaining > windowMs + CLOCK_SKEW_MS) return null
  const elapsed = windowMs - remaining
  if (elapsed <= 0) return 0
  return (elapsed / windowMs) * 100
}
