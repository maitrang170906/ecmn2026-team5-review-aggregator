# Glowlist — K-beauty Multi-Retailer Review Aggregator (Team 5)

**ECMN2026 · Full-stack JavaScript Web Development (Emmanuel Bruno, Université de Toulon)**

| TMU ID | Name |
|---|---|
| 24K610014 | Doan Ngoc Anh |
| 24K610109 | Lai Khanh Phuong |
| 24K610095 | Nguyen Bao Ngoc |
| 24K610127 | Nguyen Mai Trang |
| 24K610126 | Bui Mai Trang |

Built on top of the course starter [`ebpro/fullstack-minimal-app`](https://github.com/ebpro/fullstack-minimal-app) (product catalog + mock scraper). The original starter README is kept in [`docs/STARTER_README.md`](docs/STARTER_README.md).

![Product page with aggregated reviews](docs/screenshot-product-page.png)

---

## 1. What the application does

A best-selling skincare product is reviewed in many places, with different ratings on each store. **Glowlist focuses on one niche, K-beauty**: for 10 real best-sellers (COSRX, Anua, Round Lab, Torriden, SKIN1004, Beauty of Joseon, LANEIGE, rom&nd) it fetches reviews from **Olive Young Global, YesStyle and Amazon**, stores them in MySQL and turns them into **one consolidated view** — statistics, retailer comparison, customer insights and a side-by-side comparison of products.

| Data | Real or simulated? |
|---|---|
| Products: brand, name, size, price, description, image, product links | **Real** — researched by the team on 29/11/2026 (`docs/research/Glowlist_research_data_Team5.xlsx`) |
| Rating and number of ratings shown on each retailer's page | **Real** — same research |
| Individual reviews (10 per retailer) | **Simulated** — their star ratings are calibrated on the real retailer rating; author "Simulated reviewer", no "verified purchase" badge (see §5) |

> **Why these retailers instead of Amazon / BestBuy / Walmart?** The brief asks for reviews from *multiple e-commerce sources*. For K-beauty, the relevant stores are Olive Young Global, YesStyle and Amazon (BestBuy and Walmart barely sell these products). The scraper keeps exactly the same API and review format as the course scraper.

### Features

| Feature | Where |
|---|---|
| **On-demand fetching**: reviews are retrieved only when the user clicks **Fetch Reviews** | `ReviewSummary.jsx` → `POST /api/products/:id/fetch` |
| **Persistence in MySQL**: lists and statistics load from the database, without calling the scraper again | `reviews` table, `reviewService.js` |
| **No duplicates**: re-fetching updates existing reviews instead of inserting them again (`UNIQUE (product_id, source, review_id)` + upsert) | `db/init.sql`, `fetchAndStoreReviews()` |
| **Rate-limit protection**: the same product cannot be fetched again within 5 s (HTTP 429 + "please wait") | `FETCH_COOLDOWN_MS` |
| **K-beauty catalogue**: 10 real products (Skincare, Sun Care, Lip & Makeup) with photo, price, live statistics, product search, category filter and rating badge on every card | `ProductList.jsx`, `ProductImage.jsx`, `GET /api/reviews/summary` |
| **Key numbers**: average, **weighted rating** (Bayesian), number of reviews, % verified purchases (or "Simulated" when the sample is simulated), **retailer agreement** (Consistent / Mixed / Divergent) | `StatTiles.jsx` |
| **Rating by source**: average and count per retailer, "Not sold" when a retailer does not list the product, automatic insight | `SourceBreakdown.jsx` |
| **On the retailers' pages**: the REAL rating and number of ratings of each retailer, with a link to the product page | `SourceBreakdown.jsx`, `product_listings` table |
| **Rating distribution**: 1–5★ histogram — **click a row to filter the list** to that star level | `ReviewStats.jsx` |
| **Trend timeline**: average rating per week or per month (chosen automatically from the date range) | `ReviewStats.jsx`, `timeline` in `/aggregate` |
| **What customers say**: positive / neutral / negative split + the phrases customers repeat most in **praise** and **complaints** — click a phrase to see the matching reviews | `InsightPanel.jsx`, `extractKeywords()` |
| **Review list**: source filter, sort (newest, oldest, highest, lowest), **text search**, pagination, verified-purchase badge | `ReviewList.jsx` |
| **Compare page**: pick 2–4 products, see every statistic side by side (including the real rating on the retailer sites, weighted by their number of ratings) with the best value highlighted, plus a verdict (best overall, most reviewed, most consistent) | `ComparePage.jsx`, `CompareTray.jsx` |
| **Custom hooks**: `useProductReviews()` (stats + list, cancels outdated requests, reloads after a fetch) and `useReviewSummary()` | `frontend/src/hooks/` |
| **Clear error messages**: scraper down (503), scraper too slow (504), no reviews for this product (404), invalid query (400) | `scraperClient.js`, `validators.js` |
| Product CRUD from the starter (add, edit, delete) | starter code |

![Catalogue](docs/screenshot-catalogue.png)

![Compare page](docs/screenshot-compare.png)

---

## 2. Architecture

```text
 React + Vite (5173)                 Express API (4000) — "the hub"               Scraper service (5000)
 ┌──────────────────────┐ HTTP/JSON ┌────────────────────────────────┐  HTTP    ┌──────────────────────┐
 │ ProductList (catalog) │ ────────► │ routes/products.js             │ ───────► │ GET /api/scrape/     │
 │ ProductDetail         │           │ routes/reviews.js (summary)    │          │   reviews/:productId │
 │  └ ReviewSection      │ ◄──────── │  └ services/reviewService.js   │ ◄─────── │ Olive Young Global,  │
 │ ComparePage           │           │     └ services/scraperClient   │          │ YesStyle, Amazon     │
 │ hooks/useProductReviews│          └───────────────┬────────────────┘          └──────────────────────┘
 │ hooks/useReviewSummary │                          │ SQL (mysql2 pool, ? placeholders)
 │ compare/CompareContext │                          ▼
 └──────────────────────┘                    MySQL (3306): products, categories, reviews, product_listings
```

- The **frontend never calls the scraper**: only the backend does, so URLs and rate limits stay server-side.
- Counts and averages are computed **in SQL** (`AVG`, `COUNT`, `GROUP BY`). The keyword analysis and timeline are small pure functions in `reviewService.js` (easy to read and test).
- The compare selection is shared with **React Context** (`CompareContext.jsx`) and kept in `localStorage`; the compare URL (`/compare?ids=2,3,4`) can be shared.

### Files added or changed by Team 5

```text
docs/research/Glowlist_research_data_Team5.xlsx   the team's research workbook (real products, links, ratings)
tools/build_dataset.py                      workbook -> scraper dataset + products seed (+ simulated reviews, §5)
db/init.sql, db/reviews.sql                 products seed (generated), reviews + product_listings tables
scraper-service/data/glowlist-dataset.json  dataset served by the scraper (generated)
scraper-service/src/dataset.js, index.js    replays the dataset with the course scraper's API (+ listings)
backend/src/services/scraperClient.js       calls the scraper (timeout + error mapping)
backend/src/services/reviewService.js       SQL + statistics: list, aggregate, keywords, summary, fetch-and-store
backend/src/routes/products.js              + 3 review routes, product name search (?q=)
backend/src/routes/reviews.js               GET /api/reviews/summary
backend/src/database/queries.js             product search in the query builder
backend/src/middleware/validators.js        review query + search validation
backend/src/db.js                           UTC dates, empty-password fix (XAMPP)
backend/test/smoke.js                       tests for every review endpoint
frontend/src/App.jsx                        Glowlist header, routes, compare provider
frontend/src/compare/CompareContext.jsx     compare selection (Context + localStorage)
frontend/src/hooks/                         useProductReviews, useReviewSummary
frontend/src/components/ProductList.jsx     hero, search, rating badges, compare toggle (+ "Next" page fix)
frontend/src/components/ProductImage.jsx    product photo, or an illustration if the photo cannot load
frontend/src/components/ComparePage.jsx     compare page; CompareTray.jsx: bottom bar
frontend/src/components/reviews/*           ReviewSection, ReviewSummary, StatTiles, SourceBreakdown,
                                            ReviewStats, InsightPanel, ReviewList, StarRating
.github/workflows/ci.yml, cd.yml            CI starts the scraper for the tests; CD only on version tags
```

The **ProductPage** of the brief is `ProductDetail.jsx` (product info) + `ReviewSection.jsx` (Fetch button, statistics, list).

---

## 3. REST API

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/products/:id/fetch` | Calls the scraper, validates each review, upserts it in MySQL (one transaction) |
| `GET` | `/api/products/:id/reviews` | Stored reviews. Query: `source=oliveyoung\|musinsa\|coupang\|all`, `rating=1..5`, `q=text`, `sort=newest\|oldest\|rating_desc\|rating_asc`, `page`, `per_page` (≤ 50) |
| `GET` | `/api/products/:id/aggregate` | All statistics of one product, including the retailers' own ratings (`listings`) |
| `GET` | `/api/reviews/summary` | One line per product that has reviews (name, price, count, average, weighted average, retailers) + global totals |
| `GET` | `/api/products?q=sunscreen` | Starter product list, now with name search |

**`GET /api/products/2/aggregate`** — Anua Heartleaf 77% Soothing Toner (shortened)
```json
{ "data": {
    "overall_avg": 4.67, "weighted_avg": 4.67, "count": 30, "simulated_count": 30,
    "coverage": { "sources": 3, "of": 3 },
    "agreement": { "label": "Mixed", "spread": 0.4 },
    "sentiment": { "positive": 96.7, "neutral": 3.3, "negative": 0 },
    "keywords": {
      "praise":     [ { "phrase": "no sticky finish", "mentions": 10 }, { "phrase": "deeply hydrating", "mentions": 11 } ],
      "complaints": [ { "phrase": "noticeable scent", "mentions": 4 } ] },
    "per_source": { "Amazon": { "avg": 4.5, "count": 10 }, "Olive Young Global": { "avg": 4.9, "count": 10 }, "YesStyle": { "avg": 4.6, "count": 10 } },
    "listings": [
      { "source": "Amazon", "url": "https://www.amazon.com/dp/B08CMS8P67", "site_rating": 4.5, "site_review_count": 14869, "available": true },
      { "source": "Olive Young Global", "site_rating": 4.9, "site_review_count": 213, "…": "…" },
      { "source": "YesStyle", "site_rating": 4.6, "site_review_count": 10021, "…": "…" } ],
    "histogram": { "1": 0, "2": 0, "3": 1, "4": 8, "5": 21 },
    "timeline": [ { "period": "2026-08", "avg": 4.5, "count": 8 }, "…" ], "timeline_granularity": "month" } }
```

**`POST /api/products/2/fetch`** → `{ "data": { "fetched": 30, "inserted": 30, "updated": 0, "skipped": 0, "per_source": { "Olive Young Global": 10, "YesStyle": 10, "Amazon": 10 } } }`. Fetching again → `"inserted": 0, "updated": 30` (no duplicate rows). The same call stores the retailers' ratings in `product_listings`.

### How the statistics are computed

| Statistic | Formula |
|---|---|
| Weighted rating | Bayesian average `(C × m + avg × n) / (C + n)` with `C = 10` and `m` = mean of all stored reviews. A product with 2 reviews at 5★ does not beat one with 40 reviews at 4.6★. |
| Retailer agreement | spread = best retailer average − worst, using retailers with ≥ 3 reviews: < 0.4 **Consistent**, < 0.8 **Mixed**, otherwise **Divergent** |
| Sentiment | share of 4–5★ (positive), 3★ (neutral), 1–2★ (negative) reviews |
| Praise / complaints | each review is split into clauses; a clause is a complaint in a 1–2★ review or after "but", "issue:" or "Cons:", otherwise praise; phrases mentioned ≥ 2 times are kept (top 5) |
| Timeline | weekly buckets if the reviews span ≤ 10 weeks, monthly otherwise |

| Error | Status | Example message |
|---|---|---|
| Unknown product | 404 | `Product not found` |
| Scraper has no data for this product | 404 | `No reviews available from the sources for this product` |
| Fetch clicked again within 5 s | 429 | `Reviews were just fetched. Please wait 4s before fetching again.` |
| Scraper not running | 503 | `Scraper service unavailable. Is it running on http://localhost:5000?` |
| Scraper too slow (> 8 s) | 504 | `Scraper did not answer within 8000 ms` |
| Invalid query (`source=amazon`, `rating=9`) | 400 | `Validation failed` + details |

---

## 4. Database

```sql
CREATE TABLE reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,                 -- FK products(id) ON DELETE CASCADE
  source VARCHAR(32) NOT NULL,             -- Olive Young Global | YesStyle | Amazon
  review_id VARCHAR(64) NOT NULL,          -- id from the source, e.g. OYG_P02_001
  author VARCHAR(100) NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title VARCHAR(255), body TEXT,
  created_at TIMESTAMP NOT NULL,           -- when the customer wrote the review
  verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,
  fetched_at TIMESTAMP NOT NULL,           -- last time we retrieved it
  UNIQUE KEY uq_review (product_id, source, review_id)
);
```

- `UNIQUE (product_id, source, review_id)` + `INSERT … ON DUPLICATE KEY UPDATE` = no duplicates; `fetched_at` records the last retrieval.
- All queries use `?` placeholders (no SQL injection), including the search terms. `ORDER BY` uses a whitelist because it cannot be parameterized.
- Each scraped review is validated before insert (known source, integer rating 1–5, non-empty id); invalid ones are counted in `skipped`.
- `product_listings (product_id, source, url, site_rating, site_review_count, available)` stores what each retailer's own page shows, `UNIQUE (product_id, source)`.

---

## 5. Data source

**1. Research (real data).** On 29/11/2026 each team member researched 2 products on Olive Young Global, YesStyle and Amazon US and filled the workbook `docs/research/Glowlist_research_data_Team5.xlsx`: brand, exact product and size, price, description, image link, and for every retailer the product link, the rating shown on the page and its number of ratings (or "not sold").

**2. Dataset build.** `python3 tools/build_dataset.py docs/research/Glowlist_research_data_Team5.xlsx` validates the workbook (ratings 0–5, links, categories), shortens tracking links (Amazon → `/dp/ASIN`), writes the products into `db/init.sql` and the dataset read by the scraper into `scraper-service/data/glowlist-dataset.json`.

**3. Reviews (simulated).** Copying hundreds of real customer reviews into a public repository raises copyright and privacy issues, and the retailers forbid automated scraping. So for every retailer that sells a product the script generates **10 simulated reviews**:
- their star ratings are drawn so that **their average matches the real rating** recorded on that retailer (e.g. Anua on Olive Young Global: real 4.9 → sample average 4.9);
- the text is mild and generic (texture, finish, scent, packaging), never a serious claim about a real brand;
- the author is always **"Simulated reviewer"**, they never carry the "verified purchase" badge, and the UI explains it under the list;
- they are deterministic (seeded), so re-fetching never creates duplicates.
The workbook also has a "Reviews" sheet: real reviews entered there (names removed) are used instead of simulated ones.

**4. Scraper service.** `scraper-service/src/dataset.js` replays this dataset with **the same API as the course scraper** (`GET /api/scrape/reviews/:productId`, 8-field reviews, 404 for unknown products), plus a `listings` field with the retailers' real ratings. The backend's on-demand fetch did not need to change.

## 6. Installation and running

Requirements: **Node.js 22+**, and either **Docker Desktop** (option A) or **MySQL/MariaDB** e.g. XAMPP (option B).

### Option A — Docker (everything in one command)

```bash
docker compose up --build
```
Starts MySQL (3306), backend (4000), scraper (5000) and frontend (5173). Open <http://localhost:5173>.

> Already ran an older version? The database is created only once, so reset it to load the Glowlist catalogue:
> `docker compose down -v && docker compose up --build` (this wipes the old data).

### Option B — Local (XAMPP / MySQL)

1. Start **MySQL** in XAMPP. In phpMyAdmin create the database `minimal_app_db`, then **Import** `db/init.sql`.
2. `cp backend/.env.example backend/.env` — with XAMPP's default account set `DB_USER=root` and `DB_PASSWORD=` (empty).
3. `npm run setup` (installs everything) then `npm run dev` (backend + frontend + scraper).
4. Open <http://localhost:5173>.

### Using the app

1. Open a product (e.g. **Anua Heartleaf 77% Soothing Toner**) and click **Fetch Reviews**.
2. Read the key numbers, the rating per retailer, the distribution and the trend; click a star row or a praise/complaint phrase to filter the reviews.
3. Click **+ Add to comparison** on 2–4 products (or **+ Compare** on the catalogue cards), then **Compare now**.
4. Click **Fetch Reviews** again after 5 s → "0 new, … already stored": no duplicates.

### Tests

```bash
npm --workspace=backend test   # smoke tests: catalog, aggregate fields, fetch twice → no duplicates, filters, search, summary, 400/404
npm run lint                   # ESLint backend + frontend
```
The same tests run on GitHub Actions at every push (`.github/workflows/ci.yml`). Manual requests are in `api-tests.http`.

---

## 7. Known limitations and future work

- Individual reviews are **simulated** (products and retailer ratings are real). A production version would use the retailers' official APIs or partner feeds instead of manual research.
- The retailer ratings are a snapshot of 29/11/2026; the research workbook must be updated and the build script re-run to refresh them.
- Product photos are loaded from the retailers' image servers; if one blocks it, the app shows an illustration instead.
- The praise/complaint analysis is a simple rule-based heuristic (no language model); it works best on short, clearly worded reviews.
- The 5 s cooldown is kept in memory: it resets when the backend restarts and is per server instance.
- No authentication: anyone using the app can trigger a fetch or edit products.
- Ideas: scheduled refresh, alerts when the rating drops, CSV export.

## 8. LLM usage

See [`LLM_Usage.md`](LLM_Usage.md).
