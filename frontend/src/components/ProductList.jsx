import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import PropTypes from 'prop-types'
import { useReviewSummary } from '../hooks/useReviewSummary'
import { useCompare } from '../compare/CompareContext'
import StarRating from './reviews/StarRating'
import ProductImage from './ProductImage'

// ---------------------------------------------------------------------------
// ProductList.jsx — Catalogue page (starter component, extended by Team 5)
// ---------------------------------------------------------------------------
// Starter features: grid with pagination (9 per page), category filter, delete.
// Team 5 additions:
// - Hero with live statistics from GET /api/reviews/summary
// - Name search (?q=) sent to the backend, debounced while typing
// - Each card shows the review rating (or "No reviews yet") and a
//   "+ Compare" toggle that feeds the compare tray / compare page
// - The filters stay mounted while loading (no early return), so the search
//   box keeps the keyboard focus while results refresh.
// ---------------------------------------------------------------------------

export default function ProductList({ categories = [], backend, backendAvailable = null }) {
  const [page, setPage] = useState(1)
  const [perPage] = useState(9)
  const [products, setProducts] = useState([])
  const [meta, setMeta] = useState({ total: 0, page: 1, per_page: perPage, total_pages: 1 })
  const [categoryFilter, setCategoryFilter] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [loading, setLoading] = useState(false)

  const summary = useReviewSummary(backend)
  const { ids: compareIds, toggle: toggleCompare, isFull } = useCompare()

  // Debounce: wait 300 ms after the last keystroke before querying the API
  useEffect(() => {
    const t = globalThis.setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1) }, 300)
    return () => globalThis.clearTimeout(t)
  }, [search])

  // Team 5 fix: page, filter and search are passed as arguments, so fetchPage
  // does not depend on them (before, a page change re-ran the "reset to page 1"
  // effect and the Next button looked broken).
  const fetchPage = useCallback(async (p, c, q) => {
    setLoading(true)
    try {
      const params = new globalThis.URLSearchParams({ page: String(p), per_page: String(perPage) })
      if (c) params.set('category_id', c)
      if (q) params.set('q', q)
      const res = await fetch(`${backend}/api/products?${params.toString()}`)
      const body = await res.json()
      setProducts(body.data || [])
      setMeta(body.meta || { total: 0, page: p, per_page: perPage, total_pages: 1 })
    } catch (err) {
      console.error('Fetch page failed', err)
    } finally {
      setLoading(false)
    }
  }, [backend, perPage])

  // One effect for page, category and search changes
  useEffect(() => { fetchPage(page, categoryFilter, debouncedSearch) }, [page, categoryFilter, debouncedSearch, fetchPage])

  const handleDelete = async (id) => {
    if (!globalThis.confirm('Delete this product?')) return
    try {
      const res = await fetch(`${backend}/api/products/${id}`, { method: 'DELETE' })
      if (res.status === 204) fetchPage(page, categoryFilter, debouncedSearch)
      else globalThis.alert('Delete failed')
    } catch (err) {
      console.error(err)
      globalThis.alert('Delete failed')
    }
  }

  const stats = summary.meta

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-rose-100 via-pink-50 to-amber-50 border border-rose-100 p-6 sm:p-10">
        <p className="text-rose-600 text-xs font-semibold uppercase tracking-widest">K-beauty · multi-retailer review aggregator</p>
        <h2 className="mt-2 text-4xl sm:text-5xl font-serif leading-tight max-w-2xl text-slate-900">Your glow, <em className="text-rose-600">fact-checked.</em></h2>
        <p className="mt-3 text-slate-600 max-w-2xl">
          Best-selling K-beauty products from Olive Young Global, YesStyle and Amazon — reviews fetched when you ask, stored, and turned into clear statistics so you can compare skincare and makeup before you buy.
        </p>
        <dl className="mt-6 grid grid-cols-3 gap-3 max-w-xl">
          <Stat label="Products with reviews" value={stats ? stats.products_with_reviews : '…'} />
          <Stat label="Reviews collected" value={stats ? stats.total_reviews : '…'} />
          <Stat label="Retailers" value={stats ? stats.sources : 3} />
        </dl>
        <p className="mt-4 text-[11px] text-slate-500">Course project (ECMN2026, Team 5): products, prices, links and retailer ratings were collected by our team in November 2026. Individual reviews are simulated, calibrated on those real ratings.</p>
      </section>

      {/* Filters */}
      <section className="flex flex-wrap items-end justify-between gap-4" aria-label="Search and filters">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="product-search" className="block text-xs font-medium text-gray-600 mb-1">Search products</label>
            <input
              id="product-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. sunscreen, toner, tint…"
              className="border rounded-md px-3 py-2 w-64 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>
          <div>
            <label htmlFor="category-filter" className="block text-xs font-medium text-gray-600 mb-1">Category</label>
            <select
              id="category-filter"
              value={categoryFilter}
              onChange={e => { setCategoryFilter(e.target.value); setPage(1) }}
              className="border px-3 py-2 rounded-md"
            >
              <option value="">All categories</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>
        <Link
          to="/add"
          className="px-4 py-2 bg-emerald-600 text-white rounded-md shadow hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-opacity-50"
          aria-label="Add a new product to the catalog"
        >
          Add product
        </Link>
      </section>

      {backendAvailable === false ? (
        <div className="py-8 text-center text-red-700 bg-red-50 rounded p-4">The backend is currently unavailable. Products cannot be loaded. Please try again later.</div>
      ) : !loading && products.length === 0 ? (
        <div className="py-8 text-center text-gray-500">{debouncedSearch ? `No product matches “${debouncedSearch}”.` : 'No products yet.'}</div>
      ) : (
        <ul className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 list-none ${loading ? 'opacity-60' : ''}`} aria-label="Product catalog" aria-busy={loading}>
          {products.map(p => {
            const rev = summary.byId.get(p.id)
            const inCompare = compareIds.includes(p.id)
            return (
              <li key={p.id} className="bg-white rounded-xl border shadow-sm hover:shadow-lg overflow-hidden transition-shadow flex flex-col">
                <Link
                  to={`/product/${p.id}`}
                  className="block hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset flex-1"
                  aria-label={`View details for ${p.name} - $${Number(p.price).toFixed(2)}`}
                >
                  <div className="h-44 w-full overflow-hidden bg-gray-100">
                    <ProductImage name={p.name} categoryName={p.category_name} imageUrl={p.image_url} className="w-full h-full" />
                  </div>
                  <div className="p-4">
                    <div className="text-xs uppercase tracking-wide text-gray-500">{p.category_name || 'Uncategorized'}</div>
                    <div className="text-lg font-semibold text-gray-900">{p.name}</div>
                    {/* Team 5: rating badge from stored reviews */}
                    {rev ? (
                      <div className="mt-1 flex items-center gap-2 text-sm">
                        <StarRating value={rev.avg} size="text-sm" />
                        <span className="font-semibold text-gray-800">{rev.avg.toFixed(1)}</span>
                        <span className="text-gray-500">· {rev.count} reviews · {rev.sources}/3 retailers</span>
                      </div>
                    ) : (
                      <div className="mt-1 text-sm text-gray-400">No reviews fetched yet</div>
                    )}
                    <div className="mt-2 text-xl font-bold text-emerald-700" aria-label={`Price: ${Number(p.price).toFixed(2)} dollars`}>
                      ${Number(p.price).toFixed(2)}
                    </div>
                  </div>
                </Link>
                <div className="px-4 pb-4 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleCompare(p.id)}
                    disabled={!inCompare && (isFull || !rev)}
                    aria-pressed={inCompare}
                    title={!rev ? 'Fetch reviews first to compare this product' : undefined}
                    className={`px-3 py-1 rounded-md text-sm border focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-40 disabled:cursor-not-allowed ${
                      inCompare ? 'bg-amber-400 border-amber-400 text-slate-900 font-semibold' : 'bg-white hover:bg-gray-50 text-gray-700'
                    }`}
                  >
                    {inCompare ? '✓ Comparing' : '+ Compare'}
                  </button>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/product/${p.id}/edit`}
                      className="px-3 py-1 text-sm text-blue-700 rounded hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      aria-label={`Edit ${p.name}`}
                    >
                      Edit
                    </Link>
                    <button
                      className="px-3 py-1 text-sm text-red-600 rounded hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500"
                      onClick={() => handleDelete(p.id)}
                      aria-label={`Delete ${p.name}`}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <nav className="flex items-center justify-center gap-4" aria-label="Product pagination">
        <button
          className="px-3 py-1 border rounded disabled:opacity-50 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          onClick={() => setPage(p => Math.max(1, p - 1))}
          disabled={meta.page === 1}
          aria-label="Go to previous page"
        >
          Previous
        </button>
        <div className="text-sm text-gray-600" aria-live="polite" aria-atomic="true">
          Page {meta.page} of {meta.total_pages} — {meta.total} total items
        </div>
        <button
          className="px-3 py-1 border rounded disabled:opacity-50 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          onClick={() => setPage(p => Math.min(meta.total_pages, p + 1))}
          disabled={meta.page === meta.total_pages}
          aria-label="Go to next page"
        >
          Next
        </button>
      </nav>
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl bg-white/80 border border-rose-100 px-3 py-2 shadow-sm">
      <dt className="text-[11px] uppercase tracking-wide text-rose-500">{label}</dt>
      <dd className="text-2xl font-bold text-slate-900">{value}</dd>
    </div>
  )
}

Stat.propTypes = { label: PropTypes.string.isRequired, value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]) }

ProductList.propTypes = {
  categories: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.number.isRequired,
    name: PropTypes.string.isRequired,
  })),
  backend: PropTypes.string.isRequired,
  backendAvailable: PropTypes.bool,
}
