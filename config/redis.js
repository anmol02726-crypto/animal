/**
 * filename: config/redis.js
 * purpose: Redis client setup for OTP, locations, sessions.
 * key exports: redis
 * author: RESQ Backend Team
 */

const Redis = require("ioredis");
const dotenv = require("dotenv");
const { logInfo, logError } = require("../utils/logger");

dotenv.config();

const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379");

redis.on("connect", () => {
  logInfo("REDIS", "CONNECT", "Redis connected successfully");
});

redis.on("error", (err) => {
  logError("REDIS", "ERROR", err.message);
});

module.exports = redis;

