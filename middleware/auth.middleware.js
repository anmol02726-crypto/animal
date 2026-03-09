/**
 * filename: middleware/auth.middleware.js
 * purpose: JWT authentication and role-based access control.
 * key exports: verifyToken, requireRole, requireVerified
 * author: RESQ Backend Team
 */

const jwt = require("jsonwebtoken");
const dotenv = require("dotenv");
const redis = require("../config/redis");
const { error } = require("../utils/response");
const { logWarn } = require("../utils/logger");

dotenv.config();

const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
      return error(res, "Authorization token missing", 401);
    }

    const isBlacklisted = await redis.get(`blacklist:${token}`);
    if (isBlacklisted) {
      return error(res, "Session expired. Please log in again.", 401);
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    return next();
  } catch (err) {
    logWarn("AUTH", "VERIFY_TOKEN_FAILED", err.message);
    return error(res, "Invalid or expired token", 401);
  }
};

const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return error(res, "Forbidden: insufficient permissions", 403);
    }
    return next();
  };

const requireVerified = (req, res, next) => {
  if (!req.user || !req.user.isVerified) {
    return error(res, "Please verify your phone number before continuing", 403);
  }
  return next();
};

module.exports = {
  verifyToken,
  requireRole,
  requireVerified,
};

