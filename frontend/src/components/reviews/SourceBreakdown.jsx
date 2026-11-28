import PropTypes from 'prop-types'
import { SOURCES, sourceStyle } from './sources'

// Average rating per platform, as a horizontal bar chart (bar length = avg / 5).
// Pure CSS bars: no chart library needed for 3 values.
export default function SourceBreakdown({ perSource, agreement, listings = [] }) {
  const listingBy = Object.fromEntries(listings.map((l) => [l.source, l]))
  const rows = SOURCES.map((s) => ({ ...s, ...(perSource?.[s.name] || { avg: null, count: 0 }) }))
  // Simple insight for managers: which platform rates the product best / worst
  const rated = rows.filter((r) => r.avg !== null).sort((a, b) => b.avg - a.avg)
  const best = rated[0]
  const worst = rated[rated.length - 1]
  const gap = best && worst ? best.avg - worst.avg : 0

  return (
    <section className="bg-white rounded-lg border p-4" aria-labelledby="source-breakdown-heading">
      <h3 id="source-breakdown-heading" className="font-semibold text-gray-900 mb-3">Rating by source</h3>
      <table className="w-full text-sm">
        <thead className="sr-only">
          <tr><th>Source</th><th>Average rating</th><th>Reviews</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <th scope="row" className="py-1.5 pr-3 text-left font-medium text-gray-700 w-32 whitespace-nowrap">{r.name}</th>
              <td className="py-1.5 pr-3 w-full">
                <div className="h-4 bg-gray-100 rounded" aria-hidden="true">
                  <div
                    className={`h-4 rounded ${sourceStyle(r.name).bar} transition-all`}
                    style={{ width: `${r.avg ? (r.avg / 5) * 100 : 0}%` }}
                  />
                </div>
              </td>
              <td className="py-1.5 text-right whitespace-nowrap tabular-nums text-gray-700">
                {r.avg !== null ? <><strong>{r.avg.toFixed(2)}</strong> / 5</> : <span className="text-gray-400">Not sold</span>}
                <span className="text-gray-400 ml-2">({r.count})</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rated.length > 1 && (
        <p className="mt-4 text-sm text-gray-600 bg-gray-50 rounded p-3">
          Best rated on <strong>{best.name}</strong> ({best.avg.toFixed(2)}), lowest on{' '}
          <strong>{worst.name}</strong> ({worst.avg.toFixed(2)}).{' '}
          {agreement?.label === 'Divergent'
            ? `Retailers disagree strongly: check what ${worst.name} buyers complain about before buying there.`
            : agreement?.label === 'Mixed'
              ? 'Ratings differ a little between retailers.'
              : agreement?.label === 'Consistent'
                ? 'Ratings are consistent across retailers.'
                : gap >= 0.5 ? 'The gap is large, but some retailers have very few reviews.' : 'Ratings look similar across retailers.'}
        </p>
      )}
      {/* Team 5 (Glowlist): what each retailer's own page shows, over ALL its reviews */}
      {listings.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-medium text-gray-700">On the retailers&apos; pages <span className="font-normal text-gray-400">(all reviews, when we collected)</span></h4>
          <ul className="mt-2 divide-y text-sm">
            {SOURCES.map((s) => {
              const l = listingBy[s.name]
              return (
                <li key={s.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span className="text-gray-700">{s.name}</span>
                  {!l || !l.available ? (
                    <span className="text-gray-400">Not sold</span>
                  ) : (
                    <span className="tabular-nums text-gray-700">
                      {l.site_rating !== null ? <><strong>{l.site_rating.toFixed(1)}★</strong>{' '}</> : '—'}
                      {l.site_review_count !== null && <span className="text-gray-500">· {l.site_review_count.toLocaleString()} ratings</span>}
                      {l.url && <a href={l.url} target="_blank" rel="noopener noreferrer" className="ml-2 text-rose-600 hover:underline">View ↗</a>}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}

SourceBreakdown.propTypes = {
  perSource: PropTypes.objectOf(PropTypes.shape({ avg: PropTypes.number, count: PropTypes.number })),
  agreement: PropTypes.shape({ label: PropTypes.string, spread: PropTypes.number }),
  listings: PropTypes.arrayOf(PropTypes.shape({
    source: PropTypes.string, url: PropTypes.string, site_rating: PropTypes.number,
    site_review_count: PropTypes.number, available: PropTypes.bool,
  })),
}
