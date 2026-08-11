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
