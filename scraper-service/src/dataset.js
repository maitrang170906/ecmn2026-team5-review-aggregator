/**
 * Team 5 — Glowlist research dataset loader
 *
 * The reviews served by this "scraper" are REAL reviews that the team collected
 * manually on Olive Young Global, YesStyle and Amazon (see data/glowlist-dataset.json,
 * generated from the team's workbook by tools/build_dataset.py).
 *
 * Why not scrape live? Those sites render reviews with JavaScript, some require
 * login and their terms forbid automated scraping. The service therefore replays
 * the collected snapshot with the SAME API as the course scraper (per-source
 * grouping, 8-field reviews, 404 for unknown products), so the backend's
 * on-demand fetch works unchanged.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'data', 'glowlist-dataset.json');

function load() {
  if (!fs.existsSync(FILE)) {
    console.warn(`⚠️  ${FILE} not found — run tools/build_dataset.py first. No product will have reviews.`);
    return { products: [], reviews: [], sources: [], collected_on: null };
  }
  return JSON.parse(fs.readFileSync(FILE, 'utf8'));
}

const dataset = load();
const sourceIdByName = Object.fromEntries((dataset.sources || []).map((s) => [s.name, s.id]));

// { productId: { oliveyoung: [...], yesstyle: [...], amazon: [...] } }
const reviewData = {};
for (const r of dataset.reviews) {
  const pid = String(r.product_id);
  const sid = sourceIdByName[r.source] || r.source.toLowerCase();
  reviewData[pid] = reviewData[pid] || {};
  reviewData[pid][sid] = reviewData[pid][sid] || [];
  reviewData[pid][sid].push({
    review_id: r.review_id,
    source: r.source,
    author: r.author,
    rating: r.rating,
    title: r.title,
    body: r.body,
    created_at: r.created_at,
    verified_purchase: r.verified_purchase,
  });
}

// { productId: [ { source, url, site_rating, site_review_count, available } ] }
const listings = {};
const names = {};
for (const p of dataset.products) {
  names[String(p.id)] = `${p.brand} ${p.name}`.trim();
  listings[String(p.id)] = Object.values(p.listings || {});
}

module.exports = {
  reviewData,
  listings,
  productNames: names,
  collectedOn: dataset.collected_on,
  sources: dataset.sources || [],
};
