import PropTypes from 'prop-types'

// Team 5: key numbers of the product at a glance (all computed by the backend
// in GET /api/products/:id/aggregate).
const AGREEMENT_STYLE = {
  Consistent: 'text-emerald-700',
  Mixed: 'text-amber-700',
  Divergent: 'text-red-700',
}

export default function StatTiles({ aggregate }) {
  const a = aggregate
  const tiles = [
    { label: 'Average rating', value: a.overall_avg?.toFixed(2), note: 'simple mean of all reviews' },
    { label: 'Weighted rating', value: a.weighted_avg?.toFixed(2), note: 'Bayesian, fair to small samples' },
    { label: 'Reviews', value: a.count, note: `${a.coverage.sources} of ${a.coverage.of} retailers` },
    a.simulated_count >= a.count
      ? { label: 'Review sample', value: 'Simulated', note: 'calibrated on the real retailer ratings', className: 'text-fuchsia-700' }
      : { label: 'Verified purchases', value: a.verified_pct === null ? '—' : `${Math.round(a.verified_pct)}%`, note: 'buyers confirmed by the retailer' },
    {
      label: 'Retailer agreement',
      value: a.agreement.label,
      note: a.agreement.spread === null ? 'needs 2 retailers with 3+ reviews' : `spread ${a.agreement.spread.toFixed(2)}★ between retailers`,
      className: AGREEMENT_STYLE[a.agreement.label] || 'text-gray-500',
    },
  ]

  return (
    <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3" aria-label="Key review statistics">
      {tiles.map((t) => (
        <div key={t.label} className="bg-white rounded-lg border p-3">
          <dt className="text-[11px] uppercase tracking-wide text-gray-500">{t.label}</dt>
          <dd className={`text-2xl font-bold tabular-nums ${t.className || 'text-gray-900'}`}>{t.value}</dd>
          <dd className="text-xs text-gray-500 leading-snug">{t.note}</dd>
        </div>
      ))}
    </dl>
  )
}

StatTiles.propTypes = {
  aggregate: PropTypes.shape({
    overall_avg: PropTypes.number,
    weighted_avg: PropTypes.number,
    count: PropTypes.number,
    verified_pct: PropTypes.number,
    simulated_count: PropTypes.number,
    coverage: PropTypes.shape({ sources: PropTypes.number, of: PropTypes.number }),
    agreement: PropTypes.shape({ label: PropTypes.string, spread: PropTypes.number }),
  }).isRequired,
}
