import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import PropTypes from 'prop-types'

// ---------------------------------------------------------------------------
// Team 5 — compare selection shared by the catalog, the tray and /compare.
// React Context avoids passing the selection through every component.
// The selection is remembered in localStorage (wrapped in try/catch because
// storage can be unavailable, e.g. private browsing).
// ---------------------------------------------------------------------------
export const MAX_COMPARE = 4
const STORAGE_KEY = 'team5.compare'

const CompareContext = createContext(null)

function readStored() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
    const ids = JSON.parse(raw || '[]')
    return Array.isArray(ids) ? ids.map(Number).filter(Boolean).slice(0, MAX_COMPARE) : []
  } catch {
    return []
  }
}

export function CompareProvider({ children }) {
  const [ids, setIds] = useState(readStored)

  useEffect(() => {
    try { globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(ids)) } catch { /* ignore */ }
  }, [ids])

  const toggle = useCallback((id) => {
    const n = Number(id)
    setIds((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n)
      if (prev.length >= MAX_COMPARE) return prev // full: ignore
      return [...prev, n]
    })
  }, [])

  const value = useMemo(() => ({
    ids,
    toggle,
    setIds: (next) => setIds(next.map(Number).filter(Boolean).slice(0, MAX_COMPARE)),
    clear: () => setIds([]),
    isFull: ids.length >= MAX_COMPARE,
  }), [ids, toggle])

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>
}

CompareProvider.propTypes = { children: PropTypes.node }

export function useCompare() {
  const ctx = useContext(CompareContext)
  if (!ctx) throw new Error('useCompare must be used inside <CompareProvider>')
  return ctx
}
