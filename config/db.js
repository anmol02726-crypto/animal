/**
 * filename: config/db.js
 * purpose: PostgreSQL connection pool configuration for RESQ backend.
 * key functions: getPool
 * author: RESQ Backend Team
 */

const { Pool } = require("pg");
const dotenv = require("dotenv");
const { logInfo, logError } = require("../utils/logger");

dotenv.config();

let pool;

/**
 * Get a singleton Pool instance.
 * @returns {Pool}
 */
const getPool = () => {
  if (!pool) {
    const baseConfig = process.env.DATABASE_URL
      ? {
          connectionString: process.env.DATABASE_URL,
        }
      : {
          host: process.env.DB_HOST,
          port: Number(process.env.DB_PORT || 5432),
          database: process.env.DB_NAME,
          user: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
        };

    // Supabase (and many hosted Postgres providers) require SSL.
    pool = new Pool({
      ...baseConfig,
      ssl: {
        rejectUnauthorized: false,
      },
    });

    pool
      .connect()
      .then((client) => {
        client.release();
        logInfo("DB", "CONNECT", "PostgreSQL connected successfully");
      })
      .catch((err) => {
        logError("DB", "CONNECT_ERROR", err.message);
      });
  }
  return pool;
};

module.exports = {
  getPool,
};

