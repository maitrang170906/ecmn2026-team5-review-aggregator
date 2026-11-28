import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import PropTypes from 'prop-types'
import { useCompare, MAX_COMPARE } from '../compare/CompareContext'
import { useReviewSummary } from '../hooks/useReviewSummary'
import StarRating from './reviews/StarRating'
import { SOURCES } from './reviews/sources'

// ---------------------------------------------------------------------------
// Team 5 — Compare page (/compare?ids=1,2,3)
// Puts up to 4 products side by side using the SAME statistics as the product
// page (GET /api/products/:id/aggregate, called in parallel for each product).
// The best value of each row is highlighted, and a short verdict is computed.
// ---------------------------------------------------------------------------

const fmt = (v, digits = 2) => (v === null || v === undefined ? '—' : Number(v).toFixed(digits))

// Team 5 (Glowlist): rating over ALL reviews on the retailers' own pages,
// weighted by each site's number of ratings
function siteRating(agg) {
  const ls = (agg.listings || []).filter((l) => l.available && l.site_rating !== null && l.site_review_count)
  const n = ls.reduce((sum, l) => sum + l.site_review_count, 0)
  return n ? { avg: ls.reduce((sum, l) => sum + l.site_rating * l.site_review_count, 0) / n, n } : null
}

// Each row: label, how to read the value, and which direction is "best"
const ROWS = [
  { key: 'price', label: 'Price', get: (p) => p.price, show: (v) => `$${fmt(v)}`, best: 'min' },
  { key: 'avg', label: 'Average rating', get: (p) => p.agg.overall_avg, show: (v) => <><StarRating value={v} size="text-sm" /> <span className="ml-1 font-semibold">{fmt(v)}</span></>, best: 'max' },
  { key: 'weighted', label: 'Weighted rating', hint: 'Bayesian average: fair to products with few reviews', get: (p) => p.agg.weighted_avg, show: (v) => fmt(v), best: 'max' },
  { key: 'site', label: 'Rating on retailer sites', hint: 'all ratings on the 3 sites, weighted by count', get: (p) => siteRating(p.agg)?.avg ?? null,
    show: (v, p) => (v === null ? '—' : <>{fmt(v)} <span className="text-gray-400">({siteRating(p.agg).n.toLocaleString()} ratings)</span></>), best: 'max' },
  { key: 'count', label: 'Reviews collected', get: (p) => p.agg.count, show: (v) => v, best: 'max' },
  { key: 'verified', label: 'Verified purchases', get: (p) => (p.agg.simulated_count >= p.agg.count ? null : p.agg.verified_pct),
    show: (v) => (v === null ? <span className="text-fuchsia-700">Simulated reviews</span> : `${fmt(v, 0)}%`), best: 'max' },
  { key: 'positive', label: 'Positive (4–5★)', get: (p) => p.agg.sentiment.positive, show: (v) => `${fmt(v, 0)}%`, best: 'max' },
  { key: 'negative', label: 'Negative (1–2★)', get: (p) => p.agg.sentiment.negative, show: (v) => `${fmt(v, 0)}%`, best: 'min' },
  ...SOURCES.map((s) => ({
    key: s.id, label: `${s.name} average`, get: (p) => p.agg.per_source[s.name]?.avg ?? null,
    show: (v, p) => (v === null ? <span className="text-gray-400">Not sold</span> : <>{fmt(v)} <span className="text-gray-400">({p.agg.per_source[s.name].count})</span></>),
    best: 'max',
  })),
  { key: 'agreement', label: 'Retailer agreement', get: (p) => p.agg.agreement.spread, show: (v, p) => <>{p.agg.agreement.label}{v !== null && <span className="text-gray-400"> · spread {fmt(v)}★</span>}</>, best: 'min' },
  { key: 'praise', label: 'Most praised', get: () => null, show: (v, p) => p.agg.keywords.praise[0]?.phrase ?? '—' },
  { key: 'complaint', label: 'Main complaint', get: () => null, show: (v, p) => p.agg.keywords.complaints[0]?.phrase ?? '—' },
]

export default function ComparePage({ backend }) {
  const { ids, setIds, toggle, isFull } = useCompare()
  const [searchParams, setSearchParams] = useSearchParams()
  const summary = useReviewSummary(backend)
  const [aggs, setAggs] = useState({})
  const [error, setError] = useState(null)

  // URL is the source of truth when it has ids (shareable link); otherwise use the saved selection
  useEffect(() => {
    const fromUrl = (searchParams.get('ids') || '').split(',').map(Number).filter(Boolean)
    if (fromUrl.length) setIds(fromUrl)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const current = searchParams.get('ids') || ''
    if (current !== ids.join(',')) setSearchParams(ids.length ? { ids: ids.join(',') } : {}, { replace: true })
  }, [ids, searchParams, setSearchParams])

  // Load the aggregate of every selected product in parallel
  useEffect(() => {
    if (ids.length === 0) return undefined
    const controller = new globalThis.AbortController()
    Promise.all(ids.map((id) =>
      fetch(`${backend}/api/products/${id}/aggregate`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Product ${id}: HTTP ${r.status}`))))
        .then((body) => [id, body.data])))
      .then((pairs) => { setAggs(Object.fromEntries(pairs)); setError(null) })
      .catch((err) => { if (err.name !== 'AbortError') setError(err.message) })
    return () => controller.abort()
  }, [backend, ids])

  const products = useMemo(() => ids
    .map((id) => {
      const s = summary.byId.get(id)
      return aggs[id] ? { id, name: s?.name ?? `Product ${id}`, price: s?.price ?? null, agg: aggs[id] } : null
    })
    .filter(Boolean), [ids, aggs, summary.byId])

  const withReviews = products.filter((p) => p.agg.count > 0)

  // Best value per row (only among products that have reviews)
  const bestByRow = useMemo(() => {
    const out = {}
    for (const row of ROWS) {
      if (!row.best) continue
      const values = withReviews.map((p) => row.get(p)).filter((v) => v !== null && v !== undefined)
      if (values.length < 2) continue
      out[row.key] = row.best === 'max' ? Math.max(...values) : Math.min(...values)
    }
    return out
  }, [withReviews])

  const verdict = useMemo(() => {
    if (withReviews.length < 2) return null
    const by = (fn) => [...withReviews].sort((a, b) => fn(b) - fn(a))[0]
    return {
      best: by((p) => p.agg.weighted_avg),
      mostReviewed: by((p) => p.agg.count),
      mostTrusted: by((p) => -(p.agg.agreement.spread ?? 99)),
    }
  }, [withReviews])

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-2xl font-bold text-gray-900">Compare products</h2>
        <p className="text-gray-600 mt-1">Choose 2 to {MAX_COMPARE} products that already have reviews. Ratings from Olive Young Global, YesStyle and Amazon are put side by side.</p>
      </section>

      {/* Picker: products that have stored reviews */}
      <section className="bg-white rounded-xl border p-4" aria-labelledby="picker-heading">
        <h3 id="picker-heading" className="font-semibold text-gray-900 mb-3">
          Products with reviews <span className="text-gray-400 font-normal">({ids.length}/{MAX_COMPARE} selected)</span>
        </h3>
        {summary.loading ? (
          <p className="text-gray-500 text-sm">Loading…</p>
        ) : summary.list.length === 0 ? (
          <p className="text-gray-600 text-sm">No product has reviews yet. Open a product and click <strong>Fetch Reviews</strong> first.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {summary.list.map((s) => {
              const selected = ids.includes(s.product_id)
              return (
                <li key={s.product_id}>
                  <button
                    type="button"
                    onClick={() => toggle(s.product_id)}
                    disabled={!selected && isFull}
                    aria-pressed={selected}
                    className={`px-3 py-2 rounded-lg border text-sm text-left focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-40 ${
                      selected ? 'bg-slate-900 text-white border-slate-900' : 'bg-white hover:bg-gray-50'
                    }`}
                  >
                    <span className="font-medium">{selected ? '✓ ' : '+ '}{s.name}</span>
                    <span className={`block text-xs ${selected ? 'text-slate-300' : 'text-gray-500'}`}>★ {fmt(s.avg)} · {s.count} reviews</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {error && <div role="alert" className="p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">{error}</div>}

      {verdict && (
        <section className="grid gap-3 sm:grid-cols-3" aria-label="Verdict">
          <VerdictCard title="Best overall" product={verdict.best} detail={`Weighted rating ${fmt(verdict.best.agg.weighted_avg)}`} accent />
          <VerdictCard title="Most reviewed" product={verdict.mostReviewed} detail={`${verdict.mostReviewed.agg.count} reviews`} />
          <VerdictCard title="Most consistent across retailers" product={verdict.mostTrusted} detail={verdict.mostTrusted.agg.agreement.spread === null ? 'Not enough data' : `Spread ${fmt(verdict.mostTrusted.agg.agreement.spread)}★`} />
        </section>
      )}

      {products.length >= 1 && (
        <section className="bg-white rounded-xl border overflow-x-auto" aria-label="Comparison table">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-gray-50">
                <th scope="col" className="p-3 text-left text-gray-500 font-medium w-44">Criteria</th>
                {products.map((p) => (
                  <th key={p.id} scope="col" className="p-3 text-left align-top">
                    <Link to={`/product/${p.id}`} className="font-semibold text-gray-900 hover:underline">{p.name}</Link>
                    {verdict?.best.id === p.id && <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-medium">Best overall</span>}
                    <button type="button" onClick={() => toggle(p.id)} className="block mt-1 text-xs text-gray-400 hover:text-red-600">Remove</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.key} className="border-b last:border-0">
                  <th scope="row" className="p-3 text-left font-medium text-gray-600 align-top" title={row.hint}>
                    {row.label}
                    {row.hint && <span className="block text-xs font-normal text-gray-400">{row.hint}</span>}
                  </th>
                  {products.map((p) => {
                    if (p.agg.count === 0 && row.key !== 'price') {
                      return <td key={p.id} className="p-3 text-gray-400">{row.key === 'avg' ? 'No reviews stored — fetch first' : '—'}</td>
                    }
                    const v = row.get(p)
                    const isBest = row.best && bestByRow[row.key] !== undefined && v === bestByRow[row.key]
                    return (
                      <td key={p.id} className={`p-3 align-top tabular-nums ${isBest ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'text-gray-800'}`}>
                        {row.show(v, p)}
                        {isBest && <span className="sr-only"> (best)</span>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {ids.length === 1 && <p className="text-sm text-gray-500">Select at least one more product to compare.</p>}
    </div>
  )
}

function VerdictCard({ title, product, detail, accent = false }) {
  return (
    <div className={`rounded-xl border p-4 ${accent ? 'bg-amber-50 border-amber-200' : 'bg-white'}`}>
      <div className="text-xs uppercase tracking-wide text-gray-500">{title}</div>
      <Link to={`/product/${product.id}`} className="block mt-1 text-lg font-bold text-gray-900 hover:underline">{product.name}</Link>
      <div className="text-sm text-gray-600">{detail}</div>
    </div>
  )
}

VerdictCard.propTypes = {
  title: PropTypes.string.isRequired,
  product: PropTypes.shape({ id: PropTypes.number, name: PropTypes.string }).isRequired,
  detail: PropTypes.string,
  accent: PropTypes.bool,
}

ComparePage.propTypes = { backend: PropTypes.string.isRequired }
