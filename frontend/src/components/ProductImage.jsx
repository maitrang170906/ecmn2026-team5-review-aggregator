import { useState } from 'react'
import PropTypes from 'prop-types'

// ---------------------------------------------------------------------------
// Team 5 — product picture
// If the product has a real image URL, show it. Otherwise (our K-beauty seed
// uses image_url = NULL) draw an illustration: a soft gradient per category
// and an icon chosen from keywords in the product name. No external image
// service, no copyright issue, works offline.
// ---------------------------------------------------------------------------
const ICONS = [
  [/snail|mucin/i, '🐌'],
  [/heartleaf|centella|cica|calming|soothing/i, '🌿'],
  [/toner/i, '💧'],
  [/sleeping mask|lip/i, '💋'],
  [/sun ?stick|stick/i, '🧴'],
  [/sun|spf/i, '☀️'],
  [/foam|cleans/i, '🫧'],
  [/toner|hydrat/i, '💧'],
  [/serum|niacinamide|brighten/i, '✨'],
  [/centella|calming|cica/i, '🌿'],
  [/snail|essence/i, '🐌'],
  [/mask/i, '🎭'],
  [/lip|tint/i, '💄'],
  [/cushion|foundation/i, '🪞'],
  [/brow|pencil/i, '✏️'],
  [/powder/i, '🌸'],
  [/hair/i, '💆'],
  [/hand/i, '🤲'],
  [/body|lotion/i, '🧴'],
]

const CATEGORY_BG = {
  Skincare: 'from-emerald-50 to-teal-100',
  'Sun Care': 'from-amber-50 to-orange-100',
  Makeup: 'from-rose-50 to-pink-100',
  'Hair & Body': 'from-violet-50 to-indigo-100',
  'Lip & Makeup': 'from-rose-50 to-pink-100',
}

// Real URLs are shown as photos, except the starter's grey placeholder service
const isRealImage = (url) => Boolean(url) && !/placehold\.co/.test(url)

export default function ProductImage({ name, categoryName, imageUrl, className = '' }) {
  // If the retailer blocks the image (hotlink protection), fall back to the illustration
  const [broken, setBroken] = useState(false)
  if (isRealImage(imageUrl) && !broken) {
    return (
      <div className={`bg-white grid place-items-center ${className}`}>
        <img
          src={imageUrl}
          alt={`${name} product image`}
          className="max-h-full max-w-full object-contain p-3"
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setBroken(true)}
        />
      </div>
    )
  }
  const icon = (ICONS.find(([re]) => re.test(name)) || [null, '🛍️'])[1]
  const bg = CATEGORY_BG[categoryName] || 'from-gray-50 to-gray-200'
  return (
    <div className={`bg-gradient-to-br ${bg} grid place-items-center ${className}`} role="img" aria-label={`Illustration for ${name}`}>
      <div className="text-center px-4">
        <div className="text-6xl drop-shadow-sm" aria-hidden="true">{icon}</div>
        <div className="mt-2 text-xs font-medium uppercase tracking-widest text-gray-500" aria-hidden="true">{categoryName || 'K-beauty'}</div>
      </div>
    </div>
  )
}

ProductImage.propTypes = {
  name: PropTypes.string.isRequired,
  categoryName: PropTypes.string,
  imageUrl: PropTypes.string,
  className: PropTypes.string,
}
