/**
 * Team 5 — extended mock dataset
 *
 * The original mockReviews.js only covers product IDs 1–3, and products 2 and 3
 * describe items (headphones, LED bulb) that do not match the catalog seeded in
 * db/init.sql (Wireless Mouse, Bluetooth Speaker). This module generates review
 * sets that MATCH the catalog for more products, so the app can be demoed on
 * realistic data (several products, different ratings per retailer, products not
 * sold everywhere).
 *
 * Design choices:
 * - Deterministic: a seeded pseudo-random generator (mulberry32) means the same
 *   product always gets the same reviews and the same review_id values, so
 *   re-fetching never creates duplicates (the backend's UNIQUE key relies on it).
 * - Each product has a "profile": which retailers sell it, how many reviews each
 *   has, the average rating per retailer, and product-specific pros/cons used to
 *   write the review text.
 * - Product 1 keeps the course's original hand-written reviews (mockReviews.js).
 */

// ---------------------------------------------------------------------------
// Seeded PRNG (mulberry32) + helpers
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rand, list) => list[Math.floor(rand() * list.length)];

// Rating drawn around a target average (rounded, clamped to 1..5)
function drawRating(rand, mean) {
  const noise = (rand() + rand() + rand() - 1.5) * 1.9; // roughly -2.8..+2.8, centred
  return Math.max(1, Math.min(5, Math.round(mean + noise)));
}

const FIRST = ['James', 'Linh', 'Olivia', 'Noah', 'Emma', 'Lucas', 'Mai', 'Sophia', 'Ethan', 'Hana', 'Daniel', 'Chloe',
  'Minh', 'Grace', 'Ryan', 'Zoe', 'Kevin', 'Ava', 'Thomas', 'Lily', 'Marco', 'Nina', 'Alex', 'Yuki'];
const LAST = ['Nguyen', 'Smith', 'Tran', 'Garcia', 'Martin', 'Lee', 'Pham', 'Brown', 'Kim', 'Dubois', 'Wilson', 'Le',
  'Taylor', 'Rossi', 'Clark', 'Hoang', 'Lopez', 'Walker', 'Bernard', 'Young'];

const SOURCES = {
  amazon: { name: 'Amazon', prefix: 'AMZ' },
  bestbuy: { name: 'BestBuy', prefix: 'BBY' },
  walmart: { name: 'Walmart', prefix: 'WMT' },
};

// ---------------------------------------------------------------------------
// Product profiles (IDs match the products table in db/init.sql)
// retailers: { source: [reviewCount, averageRating] } — missing source = not sold there
// ---------------------------------------------------------------------------
const PROFILES = {
  2: {
    name: 'Wireless Mouse',
    retailers: { amazon: [18, 4.3], bestbuy: [10, 4.1], walmart: [8, 3.6] },
    pros: ['comfortable grip', 'long battery life', 'smooth tracking', 'quiet clicks', 'easy pairing'],
    cons: ['the scroll wheel feels loose', 'the connection drops sometimes', 'it is too small for big hands', 'the plastic feels cheap'],
  },
  3: {
    name: 'Bluetooth Speaker',
    retailers: { amazon: [16, 4.4], bestbuy: [12, 4.5], walmart: [9, 4.3] },
    pros: ['rich bass', 'loud volume', 'long battery life', 'water resistance', 'compact size'],
    cons: ['the highs sound muddy', 'charging is slow', 'pairing fails sometimes', 'there is no app support'],
  },
  4: {
    name: 'Noise Cancelling Headphones',
    retailers: { amazon: [20, 4.5], bestbuy: [14, 4.0], walmart: [6, 3.2] },
    pros: ['excellent noise cancelling', 'comfortable ear cushions', 'clear sound', 'long battery life', 'foldable design'],
    cons: ['the headband feels tight', 'the microphone is weak', 'the touch controls are confusing', 'the price is high'],
  },
  5: {
    name: 'Portable SSD 1TB',
    retailers: { amazon: [15, 4.6], bestbuy: [9, 4.5] },
    pros: ['fast transfer speed', 'compact size', 'solid build quality', 'easy setup on any computer'],
    cons: ['it gets warm', 'the cable is short', 'it needed a reformat first'],
  },
  6: {
    name: 'Learning React',
    retailers: { amazon: [12, 4.2], walmart: [5, 3.9] },
    pros: ['clear explanations', 'practical examples', 'good structure', 'beginner friendly'],
    cons: ['some examples are outdated', 'it is too basic', 'there are typos in the code'],
  },
  11: {
    name: 'Ceramic Mug',
    retailers: { amazon: [10, 4.1], walmart: [11, 3.4] },
    pros: ['nice glaze', 'good size', 'keeps coffee warm', 'dishwasher safe'],
    cons: ['it arrived chipped', 'the handle is too small', 'the colour differs from the photo'],
  },
  12: {
    name: 'Floor Lamp',
    retailers: { amazon: [9, 3.8], bestbuy: [6, 3.3], walmart: [7, 3.0] },
    pros: ['warm light', 'modern look', 'easy assembly', 'adjustable brightness'],
    cons: ['the base is wobbly', 'the light flickers', 'screws were missing', 'the power cord is short'],
  },
};

// ---------------------------------------------------------------------------
// Text templates — positive / mixed / negative
// ---------------------------------------------------------------------------
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function writeReview(rand, rating, p) {
  const pro = pick(rand, p.pros);
  let pro2 = pick(rand, p.pros);
  if (pro2 === pro) pro2 = p.pros[(p.pros.indexOf(pro) + 1) % p.pros.length];
  const con = pick(rand, p.cons);

  if (rating >= 5) {
    return {
      title: pick(rand, [`Love the ${pro}`, 'Exactly what I needed', 'Five stars, no regrets', `Great ${p.name.toLowerCase()}`]),
      body: `${cap(pro)} and ${pro2}. ${pick(rand, ['Would buy again.', 'Highly recommend it.', 'Worth every penny.', 'Very happy with this purchase.'])}`,
    };
  }
  if (rating === 4) {
    return {
      title: pick(rand, ['Very good overall', 'Solid choice', 'Happy with it', 'Good value']),
      body: `${cap(pro)} and ${pro2}. Only small issue: ${con}. ${pick(rand, ['Still recommended.', 'Good for the price.', 'Overall satisfied.'])}`,
    };
  }
  if (rating === 3) {
    return {
      title: pick(rand, ['It is okay', 'Mixed feelings', 'Average product', 'Does the job']),
      body: `I like the ${pro}, but ${con}. ${pick(rand, ['Expected a bit more.', 'Not bad, not great.', 'Might return it.'])}`,
    };
  }
  return {
    title: pick(rand, [`Disappointed: ${con}`, 'Would not buy again', 'Not as described', 'Not worth it']),
    body: `${cap(con)} after a few days. ${pick(rand, ['Asked for a refund.', 'Quality control needs work.', 'Look elsewhere.', 'Very frustrating.'])}`,
  };
}

// Reviews are spread over 2025-07-01 .. 2025-10-31 (about 4 months)
const START = Date.UTC(2025, 6, 1);
const SPAN_MS = 122 * 24 * 3600 * 1000;

function buildProduct(id, profile) {
  const result = {};
  for (const [sourceKey, [count, mean]] of Object.entries(profile.retailers)) {
    const src = SOURCES[sourceKey];
    const rand = mulberry32(Number(id) * 1000 + sourceKey.length * 37 + sourceKey.charCodeAt(0));
    const reviews = [];
    for (let i = 1; i <= count; i += 1) {
      const rating = drawRating(rand, mean);
      const { title, body } = writeReview(rand, rating, profile);
      const created = new Date(START + Math.floor(rand() * SPAN_MS));
      created.setUTCSeconds(0, 0);
      reviews.push({
        review_id: `${src.prefix}_P${String(id).padStart(2, '0')}_${String(i).padStart(3, '0')}`,
        source: src.name,
        author: `${pick(rand, FIRST)} ${pick(rand, LAST).charAt(0)}.`,
        rating,
        title,
        body,
        created_at: created.toISOString(),
        verified_purchase: rand() < 0.72,
      });
    }
    reviews.sort((a, b) => a.created_at.localeCompare(b.created_at));
    result[sourceKey] = reviews;
  }
  return result;
}

const catalogReviews = {};
const catalogNames = {};
for (const [id, profile] of Object.entries(PROFILES)) {
  catalogReviews[id] = buildProduct(id, profile);
  catalogNames[id] = profile.name;
}

module.exports = { catalogReviews, catalogNames };
