/**
 * Input validation middleware using express-validator
 * 
 * Teaching points:
 * - Never trust client input
 * - Validate early, fail fast
 * - Provide clear error messages for debugging
 * - Use middleware chains for reusability
 */

import { body, param, query, validationResult } from 'express-validator';
import { AppError } from './errorHandler.js';

/**
 * Middleware to check validation results and throw AppError if invalid
 */
export function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    // Format errors for better readability
    const details = errors.array().map(err => ({
      field: err.path,
      message: err.msg,
      value: err.value,
    }));
    
    throw new AppError('Validation failed', 400, details);
  }
  next();
}

/**
 * Product validation rules
 */
export const validateProductCreate = [
  body('name')
    .trim()
    .notEmpty().withMessage('Product name is required')
    .isLength({ min: 2, max: 255 }).withMessage('Name must be 2-255 characters'),
  
  body('description')
    .optional({ nullable: true, checkFalsy: true })  // Allow null, undefined, and empty string
    .trim()
    .isLength({ max: 5000 }).withMessage('Description too long (max 5000 characters)'),
  
  body('price')
    .notEmpty().withMessage('Price is required')
    .isFloat({ min: 0, max: 999999.99 }).withMessage('Price must be between 0 and 999999.99')
    .toFloat(),
  
  body('image_url')
    .optional({ nullable: true, checkFalsy: true })  // Allow null, undefined, and empty string
    .trim()
    .isURL().withMessage('Image URL must be a valid URL')
    .isLength({ max: 1024 }).withMessage('URL too long'),
  
  body('category_id')
    .optional({ nullable: true, checkFalsy: true })  // Allow null, undefined, and empty string
    .isInt({ min: 1 }).withMessage('Category ID must be a positive integer')
    .toInt(),
  
  validate,
];

export const validateProductUpdate = [
  param('id')
    .isInt({ min: 1 }).withMessage('Product ID must be a positive integer')
    .toInt(),
  
  ...validateProductCreate,
];

export const validateProductId = [
  param('id')
    .isInt({ min: 1 }).withMessage('Product ID must be a positive integer')
    .toInt(),
  
  validate,
];

/**
 * Team 5 — review list query rules: ?source=oliveyoung&page=1&per_page=10&sort=newest
 */
export const validateReviewQuery = [
  param('id')
    .isInt({ min: 1 }).withMessage('Product ID must be a positive integer')
    .toInt(),

  query('source')
    .optional({ checkFalsy: true })
    .trim()
    .customSanitizer((v) => v.toLowerCase())
    .isIn(['oliveyoung', 'olive young', 'olive young global', 'yesstyle', 'amazon', 'all']).withMessage('Source must be oliveyoung, yesstyle, amazon or all'),

  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer')
    .toInt(),

  query('per_page')
    .optional()
    .isInt({ min: 1, max: 50 }).withMessage('Items per page must be 1-50')
    .toInt(),

  query('sort')
    .optional()
    .isIn(['newest', 'oldest', 'rating_desc', 'rating_asc']).withMessage('Sort must be newest, oldest, rating_desc or rating_asc'),

  query('rating')
    .optional({ checkFalsy: true })
    .isInt({ min: 1, max: 5 }).withMessage('Rating must be an integer 1-5')
    .toInt(),

  query('q')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 100 }).withMessage('Search must be at most 100 characters'),

  validate,
];

/**
 * Pagination validation rules
 */
export const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer')
    .toInt(),
  
  query('per_page')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('Items per page must be 1-100')
    .toInt(),
  
  query('category_id')
    .optional({ nullable: true, checkFalsy: true })  // Allow null, undefined, and empty string
    .isInt({ min: 1 }).withMessage('Category ID must be a positive integer')
    .toInt(),

  // Team 5: product name search
  query('q')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 100 }).withMessage('Search must be at most 100 characters'),
  
  validate,
];
