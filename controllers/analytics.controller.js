/**
 * filename: controllers/analytics.controller.js
 * purpose: City-level analytics for dashboards and heatmaps.
 * key functions: cityStats, heatmap, liveFeed, ngoLeaderboard
 * author: RESQ Backend Team
 */

const { getPool } = require("../config/db");
const { success, error } = require("../utils/response");
const { logError } = require("../utils/logger");

const pool = getPool();

const cityStats = async (_req, res) => {
  try {
    const [summary, bySpecies, byZone, hourly] = await Promise.all([
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE date_trunc('month', created_at) = date_trunc('month', NOW())) AS total_rescues_this_month,
           AVG(response_minutes) AS avg_dispatch_minutes,
           COUNT(*) FILTER (WHERE current_stage IN ('REHABILITATED','CLOSED')) AS animals_rehabilitated,
           (SELECT COUNT(*) FROM ngos WHERE is_active = TRUE) AS active_ngo_count
         FROM rescue_cases`
      ),
      pool.query(
        `SELECT species, COUNT(*) AS count
         FROM rescue_cases
         GROUP BY species`
      ),
      pool.query(
        `SELECT city_zone, COUNT(*) AS count
         FROM rescue_cases
         GROUP BY city_zone`
      ),
      pool.query(
        `SELECT EXTRACT(HOUR FROM created_at) AS hour, COUNT(*) AS count
         FROM rescue_cases
         GROUP BY hour
         ORDER BY hour`
      ),
    ]);

    const hourlyPattern = Array(24).fill(0);
    hourly.rows.forEach((row) => {
      const h = Number(row.hour);
      hourlyPattern[h] = Number(row.count);
    });

    return success(
      res,
      {
        total_rescues_this_month: Number(summary.rows[0].total_rescues_this_month || 0),
        avg_dispatch_minutes: Number(summary.rows[0].avg_dispatch_minutes || 0),
        animals_rehabilitated: Number(summary.rows[0].animals_rehabilitated || 0),
        active_ngo_count: Number(summary.rows[0].active_ngo_count || 0),
        rescue_by_species: bySpecies.rows,
        rescue_by_zone: byZone.rows,
        hourly_incident_pattern: hourlyPattern,
      },
      "City stats"
    );
  } catch (err) {
    logError("ANALYTICS", "CITY_STATS_FAILED", err.message);
    return error(res, "Unable to load city stats", 500);
  }
};

const heatmap = async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT city_zone AS zone_name,
              AVG(lat) AS lat,
              AVG(lng) AS lng,
              COUNT(*) AS incident_count
       FROM rescue_cases
       WHERE city_zone IS NOT NULL
       GROUP BY city_zone`
    );
    const data = rows.map((row) => ({
      zone_name: row.zone_name,
      lat: Number(row.lat),
      lng: Number(row.lng),
      incident_count: Number(row.incident_count),
      risk_level:
        row.incident_count >= 20 ? "high" : row.incident_count >= 10 ? "moderate" : "low",
    }));
    return success(res, data, "Heatmap");
  } catch (err) {
    logError("ANALYTICS", "HEATMAP_FAILED", err.message);
    return error(res, "Unable to load heatmap", 500);
  }
};

const liveFeed = async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT rce.to_stage AS stage,
              rc.species,
              rc.city_zone,
              rce.created_at
       FROM rescue_chain_events rce
       JOIN rescue_cases rc ON rc.id = rce.case_id
       WHERE rc.is_public = TRUE
       ORDER BY rce.created_at DESC
       LIMIT 20`
    );
    return success(res, rows, "Live feed");
  } catch (err) {
    logError("ANALYTICS", "LIVE_FEED_FAILED", err.message);
    return error(res, "Unable to load live feed", 500);
  }
};

const ngoLeaderboard = async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT name,
              city,
              zone,
              total_rescues,
              avg_response_minutes,
              success_rate
       FROM ngos
       WHERE is_active = TRUE
       ORDER BY success_rate DESC, total_rescues DESC
       LIMIT 20`
    );
    return success(res, rows, "NGO leaderboard");
  } catch (err) {
    logError("ANALYTICS", "NGO_LEADERBOARD_FAILED", err.message);
    return error(res, "Unable to load NGO leaderboard", 500);
  }
};

module.exports = {
  cityStats,
  heatmap,
  liveFeed,
  ngoLeaderboard,
};

