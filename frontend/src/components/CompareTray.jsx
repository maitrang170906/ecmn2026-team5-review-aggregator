import { Link, useLocation } from 'react-router-dom'
import { useCompare, MAX_COMPARE } from '../compare/CompareContext'

// Team 5: sticky bar at the bottom of the screen while products are selected
// for comparison (hidden on the compare page itself).
export default function CompareTray() {
  const { ids, clear } = useCompare()
  const { pathname } = useLocation()
  if (ids.length === 0 || pathname === '/compare') return null

  return (
    <div className="fixed bottom-0 inset-x-0 z-20 bg-rose-950/95 text-white shadow-2xl" role="region" aria-label="Compare selection">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
        <p className="text-sm">
          <strong>{ids.length}</strong> / {MAX_COMPARE} products selected for comparison
          {ids.length < 2 && <span className="text-slate-400"> — pick at least 2</span>}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={clear} className="px-3 py-1.5 text-sm rounded-md text-slate-300 hover:bg-slate-800">
            Clear
          </button>
          <Link
            to={`/compare?ids=${ids.join(',')}`}
            className={`px-4 py-1.5 text-sm font-semibold rounded-md bg-amber-400 text-slate-900 hover:bg-amber-300 ${ids.length < 2 ? 'pointer-events-none opacity-50' : ''}`}
            aria-disabled={ids.length < 2}
          >
            Compare now →
          </Link>
        </div>
      </div>
    </div>
  )
}
