import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PropTypes from 'prop-types'
import { useProductReviews } from '../../hooks/useProductReviews'
import { useCompare } from '../../compare/CompareContext'
import ReviewSummary from './ReviewSummary'
import StatTiles from './StatTiles'
import SourceBreakdown from './SourceBreakdown'
import ReviewStats from './ReviewStats'
import InsightPanel from './InsightPanel'
import ReviewList from './ReviewList'

// Container component: owns the UI state (filter, sort, page, star filter,
// search), gets data from the useProductReviews hook and passes it down to
// presentational components.
const PER_PAGE = 5

export default function ReviewSection({ backend, productId }) {
  const [source, setSource] = useState('all')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [rating, setRating] = useState(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const { ids: compareIds, toggle: toggleCompare, isFull } = useCompare()

  // Wait 300 ms after typing before querying the API
  useEffect(() => {
    const t = globalThis.setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1) }, 300)
    return () => globalThis.clearTimeout(t)
  }, [search])

  const {
    aggregate, reviews, meta, aggregateLoading, reviewsLoading, error, fetching, fetchResult, fetchReviews,
  } = useProductReviews(backend, productId, { source, page, perPage: PER_PAGE, sort, rating, q: debouncedSearch })

  const hasReviews = (aggregate?.count ?? 0) > 0
  const inCompare = compareIds.includes(Number(productId))

  // Clicking a praise/complaint phrase searches the list and scrolls to it
  const searchPhrase = (phrase) => {
    setSearch(phrase)
    setRating(null)
    globalThis.document?.getElementById('review-list-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="space-y-4">
      <ReviewSummary
        aggregate={aggregate}
        loading={aggregateLoading}
        fetching={fetching}
        fetchResult={fetchResult}
        onFetch={fetchReviews}
      />

      {error && (
        <div role="alert" className="p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
          Could not load reviews: {error}
        </div>
      )}

      {hasReviews && (
        <>
          <StatTiles aggregate={aggregate} />

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => toggleCompare(productId)}
              disabled={!inCompare && isFull}
              aria-pressed={inCompare}
              className={`px-3 py-1.5 rounded-md border disabled:opacity-40 ${inCompare ? 'bg-amber-400 border-amber-400 font-semibold' : 'bg-white hover:bg-gray-50'}`}
            >
              {inCompare ? '✓ Added to comparison' : '+ Add to comparison'}
            </button>
            {compareIds.length >= 2 && (
              <Link to={`/compare?ids=${compareIds.join(',')}`} className="text-blue-700 hover:underline">
                Compare {compareIds.length} products →
              </Link>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <SourceBreakdown perSource={aggregate.per_source} agreement={aggregate.agreement} listings={aggregate.listings} />
            <ReviewStats
              histogram={aggregate.histogram}
              timeline={aggregate.timeline}
              granularity={aggregate.timeline_granularity}
              count={aggregate.count}
              activeRating={rating}
              onRatingClick={(r) => { setRating(r); setPage(1) }}
            />
          </div>

          <InsightPanel sentiment={aggregate.sentiment} keywords={aggregate.keywords} onPhraseClick={searchPhrase} />

          <ReviewList
            reviews={reviews}
            meta={meta}
            loading={reviewsLoading}
            source={source}
            onSourceChange={(s) => { setSource(s); setPage(1) }}
            sort={sort}
            onSortChange={(s) => { setSort(s); setPage(1) }}
            page={page}
            onPageChange={setPage}
            search={search}
            onSearchChange={setSearch}
            rating={rating}
            onClearRating={() => { setRating(null); setPage(1) }}
          />
        </>
      )}
    </div>
  )
}

ReviewSection.propTypes = {
  backend: PropTypes.string.isRequired,
  productId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
}
