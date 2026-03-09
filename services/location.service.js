/**
 * filename: services/location.service.js
 * purpose: Live GPS state management using Redis and DB for operators.
 * key functions: updateOperatorLocation, getOperatorLocation, getNearbyOperators
 * author: RESQ Backend Team
 */

const redis = require("../config/redis");
const { getPool } = require("../config/db");
const { logError } = require("../utils/logger");

const pool = getPool();

const updateOperatorLocation = async (operatorId, lat, lng) => {
  const key = `location:operator:${operatorId}`;
  const payload = {
    lat,
    lng,
    timestamp: Date.now(),
  };
  try {
    await redis.set(key, JSON.stringify(payload), "EX", 600);
    // async DB update, do not await in caller
    pool
      .query(
        "UPDATE ngo_operators SET current_lat = $1, current_lng = $2 WHERE id = $3",
        [lat, lng, operatorId]
      )
      .catch((err) => {
        logError("LOCATION_SERVICE", "DB_UPDATE_FAILED", err.message);
      });
  } catch (err) {
    logError("LOCATION_SERVICE", "REDIS_SET_FAILED", err.message);
  }
};

const getOperatorLocation = async (operatorId) => {
  const key = `location:operator:${operatorId}`;
  const raw = await redis.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (err) {
    logError("LOCATION_SERVICE", "PARSE_FAILED", err.message);
    return null;
  }
};

const toRad = (val) => (val * Math.PI) / 180;

const haversineDistanceKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const getNearbyOperators = async (caseLat, caseLng, radiusKm) => {
  try {
    const { rows } = await pool.query(
      "SELECT id, user_id, ngo_id, current_lat, current_lng, is_available, vehicle_type FROM ngo_operators WHERE is_available = TRUE"
    );

    const results = [];
    for (const op of rows) {
      const loc = await getOperatorLocation(op.id);
      if (!loc) continue;
      const distanceKm = haversineDistanceKm(caseLat, caseLng, loc.lat, loc.lng);
      if (distanceKm <= radiusKm) {
        results.push({
          ...op,
          location: loc,
          distanceKm,
        });
      }
    }
    return results;
  } catch (err) {
    logError("LOCATION_SERVICE", "GET_NEARBY_FAILED", err.message);
    return [];
  }
};

module.exports = {
  updateOperatorLocation,
  getOperatorLocation,
  getNearbyOperators,
};

