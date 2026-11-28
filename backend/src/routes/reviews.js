/**
 * Team 5 — cross-product review routes, mounted at /api/reviews
 *
 * GET /api/reviews/summary
 *   One line per product that has stored reviews (count, average, weighted
 *   average, number of sources). Used by the catalog cards, the home page
 *   statistics and the compare page. Never calls the scraper.
 */
import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { reviewSummary } from '../services/reviewService.js';

const router = express.Router();

router.get('/summary', asyncHandler(async (req, res) => {
  res.json(await reviewSummary());
}));

export default router;
