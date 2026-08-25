import { useEffect, useState } from 'react'
import QuotaGauge from './QuotaGauge.jsx'
import { formatAgo } from './format.js'

function sourceLabel(source) {
  if (source === 'api') return '● live'
  if (source === 'cache') return '● cache'
  if (source === 'payload') return '● statusline'
  return '● —'
}

export default function App() {
  const [usage, setUsage] = useState(null)
  // Re-render every second so the reset countdown and "maj" stay live.
  const [, setNow] = useState(Date.now())

  useEffect(() => {
    const unsub = window.overlay?.onUsageUpdate?.((data) => setUsage(data))
    // Pull the last cached value immediately so we don't sit on "Chargement…"
    // if the first push was emitted before this listener attached.
    window.overlay?.getUsage?.().then((data) => {
      if (data) setUsage((prev) => prev ?? data)
    })
    return () => {
      if (typeof unsub === 'function') unsub()
    }
  }, [])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const ok = usage && usage.ok

  return (
    <div className="card">
      <div className="card-header">
        <div className="brand">
          <span className="brand-dot" />
          <span className="brand-name">Claude Usage</span>
        </div>
        <div className="actions">
          <button className="btn" title="Rafraîchir" onClick={() => window.overlay?.refresh?.()}>
            ↻
          </button>
          <button
            className="btn btn-close"
            title="Masquer l'overlay (garder le tray)"
            onClick={() => window.overlay?.hideOverlay?.()}
          >
            ×
          </button>
        </div>
      </div>

      {!usage && <div className="empty">Chargement…</div>}

      {usage && !ok && (
        <div className="empty error">
          Données indisponibles
          <br />
          <span className="empty-sub">{usage.error}</span>
        </div>
      )}

      {ok && (
        <>
          <QuotaGauge label="Session" sub="5 h" data={usage.fiveHour} fetchedAt={usage.fetchedAt} />
          <QuotaGauge label="Semaine" sub="7 j" data={usage.sevenDay} fetchedAt={usage.fetchedAt} />
          <div className="card-footer">
            <span className={`src src-${usage.source}`}>{sourceLabel(usage.source)}</span>
            <span className="ago">
              {usage.stale ? 'cache · ' : ''}maj {formatAgo(usage.fetchedAt)}
            </span>
          </div>
        </>
      )}
    </div>
  )
}
