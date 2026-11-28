import PropTypes from 'prop-types'

// 1–5 star histogram + trend timeline (average rating per week or per month).
// Team 5: each histogram row is a button — clicking "2 ★" filters the review
// list to 2-star reviews; clicking it again removes the filter.
export default function ReviewStats({ histogram, timeline, granularity = 'week', count, activeRating = null, onRatingClick }) {
  const total = count || 0
  const maxCount = Math.max(1, ...(timeline || []).map((w) => w.count))

  const periodLabel = (period) => (granularity === 'month'
    ? new Date(`${period}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', year: '2-digit', timeZone: 'UTC' })
    : new Date(`${period}T00:00:00Z`).toLocaleDateString(undefined, { day: '2-digit', month: 'short', timeZone: 'UTC' }))

  return (
    <section className="bg-white rounded-lg border p-4" aria-labelledby="stats-heading">
      <h3 id="stats-heading" className="font-semibold text-gray-900 mb-1">Rating distribution</h3>
      <p className="text-xs text-gray-500 mb-3">Click a row to show only those reviews.</p>
      <ul className="space-y-1 text-sm">
        {[5, 4, 3, 2, 1].map((star) => {
          const n = histogram?.[star] ?? 0
          const pct = total ? Math.round((n / total) * 100) : 0
          const active = activeRating === star
          return (
            <li key={star}>
              <button
                type="button"
                onClick={() => onRatingClick?.(active ? null : star)}
                disabled={n === 0}
                aria-pressed={active}
                className={`w-full flex items-center gap-3 rounded px-1 py-0.5 text-left focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:cursor-default ${
                  active ? 'bg-amber-50 ring-1 ring-amber-300' : 'hover:bg-gray-50'
                }`}
              >
                <span className="w-10 text-gray-700 whitespace-nowrap">{star} ★</span>
                <span className="flex-1 h-4 bg-gray-100 rounded" aria-hidden="true">
                  <span className="block h-4 bg-amber-400 rounded transition-all" style={{ width: `${pct}%` }} />
                </span>
                <span className="w-20 text-right tabular-nums text-gray-600">
                  {n} <span className="text-gray-400">({pct}%)</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {timeline && timeline.length > 0 && (
        <div className="mt-5">
          <h4 className="text-sm font-medium text-gray-700 mb-2">Trend by {granularity} (average rating)</h4>
          <ol className="flex items-end gap-2 h-28 border-b border-gray-200" aria-label={`Average rating per ${granularity}`}>
            {timeline.map((w) => (
              <li key={w.period} className="flex-1 flex flex-col items-center justify-end h-full">
                <span className="text-xs font-medium text-gray-700 tabular-nums">{w.avg.toFixed(1)}</span>
                <div
                  className="w-full max-w-10 bg-emerald-500 rounded-t"
                  style={{ height: `${(w.avg / 5) * 80}%`, opacity: 0.45 + 0.55 * (w.count / maxCount) }}
                  title={`${w.count} review(s)`}
                  aria-hidden="true"
                />
              </li>
            ))}
          </ol>
          <ol className="flex gap-2 mt-1" aria-hidden="true">
            {timeline.map((w) => (
              <li key={w.period} className="flex-1 text-center text-[11px] text-gray-500 leading-tight">
                {periodLabel(w.period)}
                <br />
                <span className="text-gray-400">{w.count} rev.</span>
              </li>
            ))}
          </ol>
          <p className="mt-1 text-[11px] text-gray-400">Darker bar = more reviews in that period.</p>
        </div>
      )}
    </section>
  )
}

ReviewStats.propTypes = {
  histogram: PropTypes.objectOf(PropTypes.number),
  timeline: PropTypes.arrayOf(PropTypes.shape({ period: PropTypes.string, avg: PropTypes.number, count: PropTypes.number })),
  granularity: PropTypes.oneOf(['week', 'month']),
  count: PropTypes.number,
  activeRating: PropTypes.number,
  onRatingClick: PropTypes.func,
}
