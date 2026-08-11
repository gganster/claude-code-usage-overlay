import { formatCountdown, colorForConsumed } from './format.js'

export default function QuotaGauge({ label, sub, data }) {
  const has = data && typeof data.utilization === 'number'
  const used = has ? data.utilization : null
  const color = colorForConsumed(used)
  const reset = has ? formatCountdown(data.resetsAt) : '—'

  return (
    <div className="gauge">
      <div className="gauge-head">
        <span className="gauge-label">
          {label}
          <span className="gauge-sub">{sub}</span>
        </span>
        <span className="gauge-value" style={{ color: has ? color.to : 'var(--muted)' }}>
          {has ? `${used}%` : '—'}
        </span>
      </div>
      <div className="track">
        <div
          className="fill"
          style={{
            width: `${has ? used : 0}%`,
            background: `linear-gradient(90deg, ${color.from}, ${color.to})`,
            boxShadow: `0 0 8px ${color.glow}`
          }}
        />
      </div>
      <div className="gauge-foot">
        <span>{has ? 'consommé' : 'indisponible'}</span>
        <span className="reset">↻ {reset}</span>
      </div>
    </div>
  )
}
