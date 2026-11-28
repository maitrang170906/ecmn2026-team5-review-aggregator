import { useEffect, useState } from 'react'

// Team 5: GET /api/reviews/summary — one line per product that has reviews.
// Returns a Map productId -> summary, plus global stats for the home page.
export function useReviewSummary(backend, refreshKey = 0) {
  const [state, setState] = useState({ byId: new Map(), list: [], meta: null, loading: true })

  useEffect(() => {
    const controller = new globalThis.AbortController()
    fetch(`${backend}/api/reviews/summary`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((body) => setState({
        byId: new Map(body.data.map((s) => [s.product_id, s])),
        list: body.data,
        meta: body.meta,
        loading: false,
      }))
      .catch((err) => {
        if (err.name !== 'AbortError') setState((s) => ({ ...s, loading: false }))
      })
    return () => controller.abort()
  }, [backend, refreshKey])

  return state
}

export default useReviewSummary
