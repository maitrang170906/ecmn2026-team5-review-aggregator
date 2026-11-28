import PropTypes from 'prop-types'

// Team 5: "What customers say" — sentiment split (by star level) and the
// phrases customers repeat most in praise and in complaints. Clicking a phrase
// searches the review list for it.
export default function InsightPanel({ sentiment, keywords, onPhraseClick }) {
  const bars = [
    { key: 'positive', label: 'Positive (4–5★)', value: sentiment.positive, color: 'bg-emerald-500' },
    { key: 'neutral', label: 'Neutral (3★)', value: sentiment.neutral, color: 'bg-gray-300' },
    { key: 'negative', label: 'Negative (1–2★)', value: sentiment.negative, color: 'bg-red-500' },
  ]

  return (
    <section className="bg-white rounded-lg border p-4" aria-labelledby="insight-heading">
      <h3 id="insight-heading" className="font-semibold text-gray-900">What customers say</h3>

      {/* Stacked sentiment bar */}
      <div className="mt-3 flex h-3 rounded-full overflow-hidden bg-gray-100" aria-hidden="true">
        {bars.map((b) => <div key={b.key} className={b.color} style={{ width: `${b.value}%` }} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
        {bars.map((b) => (
          <li key={b.key} className="flex items-center gap-1.5">
            <span className={`inline-block h-2 w-2 rounded-full ${b.color}`} aria-hidden="true" />
            {b.label}: <strong className="text-gray-900">{Math.round(b.value)}%</strong>
          </li>
        ))}
      </ul>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <PhraseList title="Customers praise" items={keywords.praise} tone="praise" onClick={onPhraseClick} />
        <PhraseList title="Common complaints" items={keywords.complaints} tone="complaint" onClick={onPhraseClick} />
      </div>
      <p className="mt-3 text-[11px] text-gray-400">
        Phrases repeated in at least 2 reviews. A phrase counts as a complaint in 1–2★ reviews or after “but”, “issue:” or “Cons:”.
      </p>
    </section>
  )
}

function PhraseList({ title, items, tone, onClick }) {
  const chip = tone === 'praise'
    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
    : 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
  return (
    <div>
      <h4 className="text-sm font-medium text-gray-700 mb-2">{tone === 'praise' ? '👍' : '👎'} {title}</h4>
      {items.length === 0 ? (
        <p className="text-sm text-gray-400">Not enough repeated mentions yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {items.map((k) => (
            <li key={k.phrase}>
              <button
                type="button"
                onClick={() => onClick?.(k.phrase)}
                className={`px-2.5 py-1 rounded-full border text-sm ${chip}`}
                title="Show reviews mentioning this"
              >
                {k.phrase} <span className="opacity-60">×{k.mentions}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const itemsShape = PropTypes.arrayOf(PropTypes.shape({ phrase: PropTypes.string, mentions: PropTypes.number }))

PhraseList.propTypes = {
  title: PropTypes.string.isRequired,
  items: itemsShape.isRequired,
  tone: PropTypes.oneOf(['praise', 'complaint']).isRequired,
  onClick: PropTypes.func,
}

InsightPanel.propTypes = {
  sentiment: PropTypes.shape({ positive: PropTypes.number, neutral: PropTypes.number, negative: PropTypes.number }).isRequired,
  keywords: PropTypes.shape({ praise: itemsShape, complaints: itemsShape }).isRequired,
  onPhraseClick: PropTypes.func,
}
