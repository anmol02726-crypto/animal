/**
 * filename: middleware/rateLimiter.middleware.js
 * purpose: Express-rate-limit configuration for auth and general API routes.
 * key exports: authLimiter, apiLimiter
 * author: RESQ Backend Team
 */

const rateLimit = require("express-rate-limit");

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = {
  authLimiter,
  apiLimiter,
};

