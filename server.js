/**
 * filename: server.js
 * purpose: Entry point for RESQ backend (Express + Socket.io + PostgreSQL + Redis).
 * key responsibilities: HTTP server, middleware, routes, WebSockets, health check.
 * author: RESQ Backend Team
 */

const http = require("http");
const path = require("path");
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const dotenv = require("dotenv");

dotenv.config();

const { authLimiter, apiLimiter } = require("./middleware/rateLimiter.middleware");
const errorHandler = require("./middleware/errorHandler.middleware");
const { initSocket } = require("./config/socket");
const { getPool } = require("./config/db");
const redis = require("./config/redis");
const { logInfo, logError } = require("./utils/logger");
const { success } = require("./utils/response");
const { isConfigured: twilioConfigured } = require("./config/twilio");
const { isConfigured: mailerConfigured } = require("./config/mailer");

// Routes (partial, core ones wired; others can be expanded)
const authRoutes = require("./routes/auth.routes");
const casesRoutes = require("./routes/cases.routes");
const analyticsRoutes = require("./routes/analytics.routes");

const app = express();

// Global middleware
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(
  express.json({
    limit: "10mb",
  })
);
app.use(
  express.urlencoded({
    extended: true,
    limit: "10mb",
  })
);
app.use(morgan("dev"));

// Serve uploaded images
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Rate limiting
app.use("/api/auth", authLimiter);
app.use("/api", apiLimiter);

// Health endpoint
app.get("/api/health", async (_req, res) => {
  const services = {
    db: "disconnected",
    redis: "disconnected",
    twilio: twilioConfigured ? "configured" : "not_configured",
    openai: process.env.OPENAI_API_KEY ? "configured" : "not_configured",
  };

  try {
    const pool = getPool();
    await pool.query("SELECT 1");
    services.db = "connected";
  } catch (err) {
    logError("HEALTHCHECK", "DB_FAILED", err.message);
  }

  try {
    await redis.ping();
    services.redis = "connected";
  } catch (err) {
    logError("HEALTHCHECK", "REDIS_FAILED", err.message);
  }

  return success(
    res,
    {
      timestamp: new Date().toISOString(),
      services,
    },
    "ok"
  );
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/cases", casesRoutes);
app.use("/api/analytics", analyticsRoutes);

// Error handler (last)
app.use(errorHandler);

const PORT = Number(process.env.PORT || 5000);

const httpServer = http.createServer(app);

// Initialize Socket.io
initSocket(httpServer);

// Start server with DB + Redis checks logged
httpServer.listen(PORT, async () => {
  const pool = getPool();
  try {
    await pool.query("SELECT 1");
    logInfo("STARTUP", "DB_OK", "PostgreSQL connection verified");
  } catch (err) {
    logError("STARTUP", "DB_ERROR", err.message);
  }

  try {
    await redis.ping();
    logInfo("STARTUP", "REDIS_OK", "Redis connection verified");
  } catch (err) {
    logError("STARTUP", "REDIS_ERROR", err.message);
  }

  logInfo("STARTUP", "SUMMARY", {
    message: "RESQ backend listening",
    port: PORT,
    env: process.env.NODE_ENV || "development",
    frontendOrigin: process.env.FRONTEND_URL || "http://localhost:3000",
  });

  // Startup banner
  // eslint-disable-next-line no-console
  console.log(`[RESQ] Server running on port ${PORT}`);
  // eslint-disable-next-line no-console
  console.log("[RESQ] WebSocket server active");
  // other logs already emitted above
});

