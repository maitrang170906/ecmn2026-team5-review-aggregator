/**
 * Review service — all SQL for the reviews feature lives here
 *
 * Team 5 notes:
 * - Routes stay thin (HTTP in / JSON out); this file holds the business logic.
 * - Every query is parameterized with `?` placeholders: user input is never
 *   concatenated into SQL (protection against SQL injection).
 * - The API always returns the same 8 review fields:
 *   review_id, source, author, rating, title, body, created_at, verified_purchase
 *   (product_id stays in the WHERE clause, not in the response).
 */

import pool from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
import { scrapeProductReviews } from './scraperClient.js';

/** Canonical source names, used to normalize what the scraper sends. */
export const SOURCES = ['Olive Young Global', 'YesStyle', 'Amazon'];
// Accepted spellings -> canonical name ("oliveyoung", "Olive Young Global", "yesstyle", ...)
const SOURCE_LOOKUP = new Map([
  ...SOURCES.map((s) => [s.toLowerCase(), s]),
  ['oliveyoung', 'Olive Young Global'],
  ['olive young', 'Olive Young Global'],
]);

/** Normalize a source name ("oliveyoung", "OLIVE YOUNG GLOBAL" -> "Olive Young Global"), or null if unknown. */
export function normalizeSource(value) {
  if (typeof value !== 'string') return null;
  return SOURCE_LOOKUP.get(value.trim().toLowerCase()) ?? null;
}

/** Columns returned to the client (the 8-field review shape). */
const REVIEW_COLUMNS = `review_id, source, author, rating, title, body, created_at, verified_purchase`;

/** Convert a DB row into the API shape (booleans and ISO dates). */
function toApiReview(row) {
  return {
    review_id: row.review_id,
    source: row.source,
    author: row.author,
    rating: Number(row.rating),
    title: row.title,
    body: row.body,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    verified_purchase: Boolean(row.verified_purchase),
  };
}

/** Throws 404 if the product does not exist in the catalog. */
export async function assertProductExists(productId) {
  const [rows] = await pool.query('SELECT id FROM products WHERE id = ?', [productId]);
  if (rows.length === 0) {
    throw new AppError('Product not found', 404);
  }
}

// ---------------------------------------------------------------------------
// GET /api/products/:id/reviews
// ---------------------------------------------------------------------------

const SORTS = {
  newest: 'created_at DESC, id DESC',
  oldest: 'created_at ASC, id ASC',
  rating_desc: 'rating DESC, created_at DESC',
  rating_asc: 'rating ASC, created_at DESC',
};

/**
 * Paginated list of stored reviews, optionally filtered by source.
 * Sorting uses a whitelist (SORTS) because ORDER BY cannot be parameterized.
 */
export async function listReviews(productId, {
  source = null, page = 1, perPage = 10, sort = 'newest', rating = null, search = null,
} = {}) {
  await assertProductExists(productId);

  const where = ['product_id = ?'];
  const params = [productId];
  if (source) {
    where.push('source = ?');
    params.push(source);
  }
  if (rating) {
    where.push('rating = ?');
    params.push(rating);
  }
  if (search) {
    // Search in title and body; the term is a parameter, % wildcards added here
    where.push('(title LIKE ? OR body LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }
  const whereSql = where.join(' AND ');
  const orderBy = SORTS[sort] || SORTS.newest;

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM reviews WHERE ${whereSql}`, params);

  const offset = (page - 1) * perPage;
  const [rows] = await pool.query(
    `SELECT ${REVIEW_COLUMNS} FROM reviews WHERE ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    [...params, perPage, offset]
  );

  return {
    data: rows.map(toApiReview),
    meta: {
      count: rows.length,
      total: Number(total),
      page,
      per_page: perPage,
      total_pages: Math.max(1, Math.ceil(Number(total) / perPage)),
      source: source || 'all',
      sort: SORTS[sort] ? sort : 'newest',
      rating: rating || null,
      q: search || null,
    },
  };
}

// ---------------------------------------------------------------------------
// GET /api/products/:id/aggregate
// ---------------------------------------------------------------------------

const round2 = (n) => (n === null || n === undefined ? null : Math.round(Number(n) * 100) / 100);

/**
 * Statistics computed in SQL (AVG / COUNT / GROUP BY) rather than in JS:
 * the database does the heavy lifting and only small results travel.
 */
export async function aggregateReviews(productId) {
  await assertProductExists(productId);

  const [[overall]] = await pool.query(
    `SELECT COUNT(*) AS count, AVG(rating) AS avg, AVG(verified_purchase) AS verified,
            SUM(author = 'Simulated reviewer') AS simulated, MAX(fetched_at) AS last_fetched_at
       FROM reviews WHERE product_id = ?`,
    [productId]
  );

  const [bySource] = await pool.query(
    `SELECT source, COUNT(*) AS count, AVG(rating) AS avg
       FROM reviews WHERE product_id = ?
      GROUP BY source ORDER BY source`,
    [productId]
  );

  const [byRating] = await pool.query(
    `SELECT rating, COUNT(*) AS count
       FROM reviews WHERE product_id = ?
      GROUP BY rating`,
    [productId]
  );

  // Raw rows for the timeline and keyword analysis (small: one product only)
  const [rows] = await pool.query(
    `SELECT rating, title, body, created_at FROM reviews WHERE product_id = ?`,
    [productId]
  );

  // Retailer page info saved at fetch time (rating over ALL reviews on the site)
  const [listingRows] = await pool.query(
    `SELECT source, url, site_rating, site_review_count, available
       FROM product_listings WHERE product_id = ? ORDER BY source`,
    [productId]
  );

  // Global mean over ALL stored reviews, used by the weighted (Bayesian) rating
  const [[globalRow]] = await pool.query(`SELECT AVG(rating) AS mean FROM reviews`);

  // Histogram always has keys 1..5, even when a bucket is empty
  const histogram = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of byRating) histogram[row.rating] = Number(row.count);

  const perSource = {};
  for (const row of bySource) {
    perSource[row.source] = { avg: round2(row.avg), count: Number(row.count) };
  }

  const count = Number(overall.count);
  const avg = count ? Number(overall.avg) : null;
  const pct = (n) => (count ? Math.round((n / count) * 1000) / 10 : 0);

  return {
    data: {
      overall_avg: count ? round2(avg) : null,
      weighted_avg: count ? round2(weightedRating(avg, count, Number(globalRow.mean) || avg)) : null,
      count,
      verified_pct: count ? Math.round(Number(overall.verified) * 1000) / 10 : null,
      simulated_count: Number(overall.simulated) || 0, // Team 5 (Glowlist): reviews generated for the course
      coverage: { sources: bySource.length, of: SOURCES.length },
      agreement: sourceAgreement(perSource),
      sentiment: {
        positive: pct(histogram[4] + histogram[5]),
        neutral: pct(histogram[3]),
        negative: pct(histogram[1] + histogram[2]),
      },
      keywords: extractKeywords(rows),
      per_source: perSource,
      listings: listingRows.map((l) => ({
        source: l.source,
        url: l.url,
        site_rating: l.site_rating === null ? null : Number(l.site_rating),
        site_review_count: l.site_review_count === null ? null : Number(l.site_review_count),
        available: Boolean(l.available),
      })),
      histogram,
      ...buildTimeline(rows),
      last_fetched_at: overall.last_fetched_at ? new Date(overall.last_fetched_at).toISOString() : null,
    },
  };
}

// ---------------------------------------------------------------------------
// Statistics helpers (pure functions: easy to test and to explain)
// ---------------------------------------------------------------------------

/**
 * Weighted rating (Bayesian average): pulls products with few reviews towards
 * the mean of all products, so 2 reviews at 5★ do not beat 40 reviews at 4.6★.
 *   weighted = (C × globalMean + avg × n) / (C + n)
 */
export const WEIGHT_C = 10;
export function weightedRating(avg, n, globalMean) {
  return (WEIGHT_C * globalMean + avg * n) / (WEIGHT_C + n);
}

/**
 * Do the retailers agree? Spread = best source average − worst source average,
 * using only sources with at least 3 reviews (smaller samples are too noisy).
 */
export function sourceAgreement(perSource) {
  const usable = Object.values(perSource).filter((s) => s.count >= 3).map((s) => s.avg);
  if (usable.length < 2) return { label: 'Not enough data', spread: null };
  const spread = round2(Math.max(...usable) - Math.min(...usable));
  const label = spread < 0.4 ? 'Consistent' : spread < 0.8 ? 'Mixed' : 'Divergent';
  return { label, spread };
}

/**
 * Trend timeline: weekly buckets when reviews span up to ~10 weeks, monthly
 * buckets otherwise (keeps the chart readable).
 */
export function buildTimeline(rows) {
  if (rows.length === 0) return { timeline: [], timeline_granularity: 'week' };
  const times = rows.map((r) => new Date(r.created_at).getTime());
  const spanDays = (Math.max(...times) - Math.min(...times)) / 86400000;
  const granularity = spanDays <= 70 ? 'week' : 'month';

  const buckets = new Map();
  rows.forEach((r, i) => {
    const d = new Date(times[i]);
    let key;
    if (granularity === 'week') {
      const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      key = monday.toISOString().slice(0, 10);
    } else {
      key = d.toISOString().slice(0, 7); // YYYY-MM
    }
    const b = buckets.get(key) || { sum: 0, count: 0 };
    b.sum += Number(r.rating);
    b.count += 1;
    buckets.set(key, b);
  });

  const timeline = [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, b]) => ({ period, avg: round2(b.sum / b.count), count: b.count }));
  return { timeline, timeline_granularity: granularity };
}

/**
 * What do customers praise / complain about?
 * Simple, explainable heuristic (no AI service), designed for real review text:
 *  1. Polarity per clause: each review (title + text) is split into sentences,
 *     then at contrast words ("but", "however", "issue:", "cons:"…). A clause is
 *     a COMPLAINT if the review has 1–2★ or if it comes after a contrast word
 *     ("…, but it pills under sunscreen"); otherwise it is PRAISE (3★ or more).
 *  2. Phrases: inside a clause, stop words ("the", "very", "really"…) cut the text
 *     into runs of meaningful words; every 1-, 2- and 3-word sequence of a run is
 *     a candidate ("pills", "white cast", "pills under sunscreen" is cut at "under").
 *     Negations stick to the next word ("not sticky", "no white cast").
 *  3. Count in how many DIFFERENT reviews each phrase appears; keep phrases seen
 *     in at least 2 reviews, prefer multi-word phrases, avoid overlapping words,
 *     return the top 5 of each list.
 */
const STOP = new Set(`a an the and or of to for in on at by with from as is are was were be been being it its it's this that
these those i i'm i've i'd me my mine we our you your they them their he she his her so very really quite too just also
even still much more most less some any all each every one ones lot lots bit little than then there here when while if
because since after before during about into over under again ever only can could would should will shall may might must
do does did done doing have has had having get gets got getting go goes going went make makes made use used using uses
product products item items thing things way day days week weeks month months time times year years hour hours minute minutes bought buy buying
purchase purchased order ordered love loved like liked good great nice amazing best better well fine okay ok overall
definitely highly recommend recommended repurchase routine part skin worth again back first second last new old many few far what which who how why
im ive id dont doesnt didnt isnt wasnt arent cant wont`.split(/\s+/))
const NEGATION = new Set(['not', 'no', 'never', "isn't", "doesn't", "don't", "didn't", "wasn't", 'without', 'zero'])
const CONTRAST = /\b(?:but|however|although|though|except|unfortunately)\b|(?:only small )?issue:|problem:|downside:|cons:/i

function candidatePhrases(clause) {
  // Commas, colons and brackets also cut phrases ("gentle, no white cast" -> 2 phrases)
  const tokens = clause.toLowerCase().replace(/[,:()/]+/g, ' the ').replace(/[^a-z0-9'\s-]+/g, ' ').split(/[\s-]+/).filter(Boolean)
  const runs = []
  let run = []
  for (let i = 0; i < tokens.length; i += 1) {
    let t = tokens[i].replace(/^'+|'+$/g, '')
    if (NEGATION.has(t) && i + 1 < tokens.length && !STOP.has(tokens[i + 1])) {
      t = `${t === 'without' || t === 'zero' ? 'no' : t.replace(/n't$/, ' not').split(' ').pop()} ${tokens[i + 1]}`
      i += 1
    }
    if (!t || STOP.has(t) || /^\d+$/.test(t) || t.length < 2) {
      if (run.length) runs.push(run)
      run = []
    } else {
      run.push(t)
    }
  }
  if (run.length) runs.push(run)

  const out = new Set()
  for (const r of runs) {
    for (let n = 1; n <= 3; n += 1) {
      for (let i = 0; i + n <= r.length; i += 1) {
        const words = r.slice(i, i + n)
        if (n === 1 && words[0].length < 4) continue // single words must be meaningful
        out.add(words.join(' '))
      }
    }
  }
  return out
}

export function extractKeywords(rows) {
  const praise = new Map() // phrase -> Set of review indexes
  const complaints = new Map()
  const add = (map, phrase, idx) => {
    if (!map.has(phrase)) map.set(phrase, new Set())
    map.get(phrase).add(idx)
  }

  rows.forEach(({ rating, title, body }, idx) => {
    const r = Number(rating)
    const text = `${title || ''}. ${body || ''}`
    for (const sentence of text.split(/[.!?;\n]+/)) {
      sentence.split(CONTRAST).forEach((part, i) => {
        if (!part || !part.trim()) return
        const negative = r <= 2 || i > 0
        for (const phrase of candidatePhrases(part)) add(negative ? complaints : praise, phrase, idx)
      })
    }
  })

  const top = (map, other) => {
    const scored = [...map.entries()]
      .map(([phrase, set]) => ({ phrase, mentions: set.size, words: phrase.split(' ') }))
      // keep phrases seen in 2+ reviews, and mostly on this side (not equally praised and criticised)
      .filter((c) => c.mentions >= 2 && c.mentions > (other.get(c.phrase)?.size || 0))
      // phrases before single words ("dewy finish" is more useful than "finish"), then by score
      .sort((a, b) => (Number(b.words.length > 1) - Number(a.words.length > 1))
        || (b.mentions * (1 + 0.35 * (b.words.length - 1))) - (a.mentions * (1 + 0.35 * (a.words.length - 1)))
        || a.phrase.localeCompare(b.phrase))
    const picked = []
    const used = new Set()
    for (const c of scored) {
      if (c.words.some((w) => used.has(w))) continue // avoid "white cast" + "cast"
      picked.push({ phrase: c.phrase, mentions: c.mentions })
      c.words.forEach((w) => used.add(w))
      if (picked.length === 5) break
    }
    return picked
  }
  return { praise: top(praise, complaints), complaints: top(complaints, praise) }
}

// ---------------------------------------------------------------------------
// GET /api/reviews/summary  (catalog cards, home page stats, compare picker)
// ---------------------------------------------------------------------------

/** One line per product that has stored reviews. */
export async function reviewSummary() {
  const [[globalRow]] = await pool.query(`SELECT AVG(rating) AS mean, COUNT(*) AS total FROM reviews`);
  const [rows] = await pool.query(
    `SELECT r.product_id, p.name, p.price, p.image_url,
            COUNT(*) AS count, AVG(r.rating) AS avg,
            COUNT(DISTINCT r.source) AS sources, MAX(r.fetched_at) AS last_fetched_at
       FROM reviews r JOIN products p ON p.id = r.product_id
      GROUP BY r.product_id, p.name, p.price, p.image_url
      ORDER BY r.product_id`
  );
  const mean = Number(globalRow.mean) || 0;
  return {
    data: rows.map((r) => ({
      product_id: Number(r.product_id),
      name: r.name,
      price: Number(r.price),
      image_url: r.image_url,
      count: Number(r.count),
      avg: round2(r.avg),
      weighted_avg: round2(weightedRating(Number(r.avg), Number(r.count), mean)),
      sources: Number(r.sources),
      last_fetched_at: new Date(r.last_fetched_at).toISOString(),
    })),
    meta: {
      products_with_reviews: rows.length,
      total_reviews: Number(globalRow.total),
      sources: SOURCES.length,
    },
  };
}

// ---------------------------------------------------------------------------
// POST /api/products/:id/fetch
// ---------------------------------------------------------------------------

// On-demand fetching + a small per-product cooldown so repeated clicks do not
// hammer the external sources (respecting their rate limits).
const FETCH_COOLDOWN_MS = Number(process.env.FETCH_COOLDOWN_MS ?? 5000);
const lastFetchByProduct = new Map();

/**
 * Validate and normalize one review coming from the scraper.
 * Returns null when the review cannot be stored safely (it is then skipped).
 */
export function normalizeScrapedReview(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const source = normalizeSource(raw.source);
  const rating = Number(raw.rating);
  const reviewId = raw.review_id != null ? String(raw.review_id).trim() : '';
  if (!source || !reviewId || !Number.isInteger(rating) || rating < 1 || rating > 5) return null;

  const created = new Date(raw.created_at);
  return {
    review_id: reviewId.slice(0, 64),
    source,
    author: (typeof raw.author === 'string' && raw.author.trim() ? raw.author.trim() : 'Anonymous').slice(0, 100),
    rating,
    title: typeof raw.title === 'string' ? raw.title.slice(0, 255) : null,
    body: typeof raw.body === 'string' ? raw.body : null,
    created_at: Number.isNaN(created.getTime()) ? new Date() : created,
    verified_purchase: Boolean(raw.verified_purchase),
  };
}

/** Validate one retailer listing from the scraper (null if unusable). */
export function normalizeListing(raw) {
  const source = normalizeSource(raw?.source);
  if (!source) return null;
  const rating = Number(raw.site_rating);
  const count = Number(raw.site_review_count);
  return {
    source,
    url: typeof raw.url === 'string' && /^https?:\/\//.test(raw.url) ? raw.url.slice(0, 1024) : null,
    site_rating: Number.isFinite(rating) && rating >= 0 && rating <= 5 && raw.site_rating !== null ? rating : null,
    site_review_count: Number.isInteger(count) && count >= 0 && raw.site_review_count !== null ? count : null,
    available: raw.available !== false,
  };
}

/**
 * Fetch reviews from the scraper and upsert them in MySQL.
 * - New review          -> INSERT (affectedRows = 1)
 * - Already stored one  -> UPDATE content + fetched_at (affectedRows = 2), no duplicate row
 * The whole batch runs in one transaction: either every review is saved or none.
 */
export async function fetchAndStoreReviews(productId) {
  await assertProductExists(productId);

  const last = lastFetchByProduct.get(productId);
  if (last && Date.now() - last < FETCH_COOLDOWN_MS) {
    const retryAfter = Math.ceil((FETCH_COOLDOWN_MS - (Date.now() - last)) / 1000);
    throw new AppError(`Reviews were just fetched. Please wait ${retryAfter}s before fetching again.`, 429, {
      retry_after: retryAfter,
    });
  }
  lastFetchByProduct.set(productId, Date.now());

  let rawReviews;
  let listings;
  try {
    ({ reviews: rawReviews, listings } = await scrapeProductReviews(productId));
  } catch (err) {
    // A failed call should not block the user from retrying right away
    lastFetchByProduct.delete(productId);
    throw err;
  }
  const reviews = rawReviews.map(normalizeScrapedReview).filter(Boolean);
  const skipped = rawReviews.length - reviews.length;

  let inserted = 0;
  let updated = 0;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const r of reviews) {
      const [result] = await conn.query(
        `INSERT INTO reviews
           (product_id, source, review_id, author, rating, title, body, created_at, verified_purchase, fetched_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
           author = VALUES(author), rating = VALUES(rating), title = VALUES(title),
           body = VALUES(body), verified_purchase = VALUES(verified_purchase), fetched_at = NOW()`,
        [productId, r.source, r.review_id, r.author, r.rating, r.title, r.body, r.created_at, r.verified_purchase]
      );
      if (result.affectedRows === 1) inserted += 1;
      else updated += 1;
    }
    // Retailer page info (rating over all reviews, total count, link), one row per source
    for (const l of listings.map(normalizeListing).filter(Boolean)) {
      await conn.query(
        `INSERT INTO product_listings (product_id, source, url, site_rating, site_review_count, available, fetched_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE url = VALUES(url), site_rating = VALUES(site_rating),
           site_review_count = VALUES(site_review_count), available = VALUES(available), fetched_at = NOW()`,
        [productId, l.source, l.url, l.site_rating, l.site_review_count, l.available]
      );
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  const perSource = {};
  for (const r of reviews) perSource[r.source] = (perSource[r.source] || 0) + 1;

  return {
    data: {
      product_id: productId,
      fetched: rawReviews.length,
      inserted,
      updated,
      skipped,
      per_source: perSource,
      fetched_at: new Date().toISOString(),
    },
  };
}
