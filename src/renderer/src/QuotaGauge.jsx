import { formatCountdown, colorForConsumed, timeProgress } from './format.js'

// Both numbers are integers rounded from noisy sources, so a strict comparison would
// turn ±1 point of rounding into a verdict. Anything inside the band reads "on pace".
const PACE_BAND = 2

export default function QuotaGauge({ label, sub, data, fetchedAt }) {
  const has = data && typeof data.utilization === 'number'
  const used = has ? data.utilization : null
  const color = colorForConsumed(used)
  const reset = has ? formatCountdown(data.resetsAt) : '—'
  // Anchored to fetchedAt, not to now: `used` was measured at that instant, and comparing
  // a live clock against a frozen measurement would drift — always toward "sous-consommation",
  // exactly when the data is a stale cache and least deserving of that reassurance.
  const pace = has ? timeProgress(data.resetsAt, data.windowMs, fetchedAt) : null
  const shown = pace === null ? null : Math.round(pace)
  const verdict =
    shown === null
      ? null
      : used - shown > PACE_BAND
        ? 'sur-consommation'
        : shown - used > PACE_BAND
          ? 'sous-consommation'
          : 'au rythme'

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
      {/* The hint sits on the track, not on the marker: a 2px bar is not a hover target. */}
      <div
        className="track"
        title={verdict ? `${shown} % du temps écoulé · ${used} % consommé — ${verdict}` : undefined}
      >
        <div
          className="fill"
          style={{
            width: `${has ? used : 0}%`,
            background: `linear-gradient(90deg, ${color.from}, ${color.to})`,
            boxShadow: `0 0 8px ${color.glow}`
          }}
        />
        {pace !== null && (
          <div
            className="pace"
            // min/max keeps the marker and its 1px ring clear of the track's rounded
            // ends, which overflow: hidden would otherwise clip them against.
            style={{ left: `min(max(calc(${pace}% - 1px), 1px), calc(100% - 3px))` }}
          />
        )}
      </div>
      <div className="gauge-foot">
        <span>{has ? 'consommé' : 'indisponible'}</span>
        <span className="reset">↻ {reset}</span>
      </div>
    </div>
  )
}
