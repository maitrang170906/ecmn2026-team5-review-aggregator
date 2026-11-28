# LLM Usage — Team 5 (Glowlist)

**Tool:** Claude (Anthropic, Claude app with code execution), used as a pair-programmer on top of the course starter `ebpro/fullstack-minimal-app`.
**Used for:** reading the course pages, planning, writing backend services/routes, React hooks and components, the research workbook template, the dataset build script, tests and a first draft of the README and of this file. **The team** did the product research on the three retailers (real prices, links, images, ratings), ran the app on our laptops, reported bugs back and edited the documentation.

## 1. Prompts

| Step | Prompt (summary) | Result |
|---|---|---|
| Context | Project page URL + submission requirements, then *"Help us complete the project step by step"* | Claude found the scraper in the starter repo and proposed extending the starter |
| Constraints | Course conventions: ES modules, `mysql2` pool, `?` placeholders, `{ data, meta }` responses, 8-field review object | Code in the starter's style (asyncHandler, AppError, express-validator, PropTypes, Tailwind) |
| Core | 3 endpoints, on-demand fetch, no duplicates, rate limits, 4 components + hook | Upsert in a transaction, SQL aggregates, timeout/503/504 mapping, 5 s cooldown |
| Upgrade | *"Make it look less simple"*, then *"focus on a cosmetics niche, use real products"* | Compare page, weighted rating, retailer agreement, praise/complaint phrases, Glowlist design |
| Data | *"We fill product links and images; can you simulate the reviews?"* | Research workbook + build script; reviews calibrated on the real retailer ratings and clearly labelled |

**Lesson:** precise constraints (formats, "deterministic ids", "label simulated data") gave code that fits; vague prompts gave a different structure.

## 2. Verification

Generated code was never accepted without running it (Claude in its sandbox, then us on our laptops with Docker, then GitHub Actions):
- **Data vs research:** for every product and retailer, the average of the simulated sample equals the real rating we recorded (e.g. Anua: Olive Young Global 4.9, YesStyle 4.6, Amazon 4.5); the "On the retailers' pages" numbers match the workbook.
- **No duplicates:** fetch twice → `inserted: 0`; `SELECT COUNT(*)` unchanged.
- **Error cases:** scraper stopped (503), unknown product or product without data (404), `source=walmart` / `rating=9` (400), double click (429).
- **Automated:** `backend/test/smoke.js` covers every endpoint (green ✓ on GitHub at each push); ESLint on backend and frontend; build script reports invalid rows (tested with a deliberately wrong rating).
- **UI:** screenshots of every page; clicked phrases checked against the list (e.g. "noticeable scent ×4" → 4 reviews).

## 3. Challenges (where the AI output was wrong or incomplete)

- **Honesty of the data:** we first asked for simulated reviews on real brands. Claude agreed only if they were clearly labelled ("Simulated reviewer", no "verified purchase" badge, note in the UI and README) and calibrated on real ratings — we kept these rules.
- **Broken image links:** the first link-cleaning rule turned Amazon image URLs into `.../images/images/...` → spotted in the generated SQL, regex fixed.
- **Keyword rule too naive for real text:** exact-phrase counting found nothing on varied reviews and split "scent" / "noticeable" → rewritten with 1–3-word phrases, negations ("not sticky") and a preference for multi-word phrases.
- **Pagination bug in the starter, found by us on a Mac:** "Next" stayed on page 1 → single `useEffect`, verified 1 → 2 → 3.
- **CI failed on GitHub, found by us in the Actions log:** `EADDRINUSE :4000` (scraper reused `PORT=4000`) → `PORT=5000`; CD needed Docker Hub secrets → only on version tags.
- **Starter bugs:** empty XAMPP password ignored (`||` → `??`); UTC vs local time shift.

## 4. Reflection

The LLM was fast for boilerplate, UI and data tooling. Human work was still essential: the product research itself, testing on our machines, reading logs, and deciding how to present simulated data honestly.
