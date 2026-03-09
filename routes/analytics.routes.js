/**
 * filename: routes/analytics.routes.js
 * purpose: City-level analytics endpoints for dashboards.
 * key routes: /city-stats, /heatmap, /live-feed, /ngo-leaderboard
 * author: RESQ Backend Team
 */

const express = require("express");
const analyticsController = require("../controllers/analytics.controller");

const router = express.Router();

router.get("/city-stats", analyticsController.cityStats);
router.get("/heatmap", analyticsController.heatmap);
router.get("/live-feed", analyticsController.liveFeed);
router.get("/ngo-leaderboard", analyticsController.ngoLeaderboard);

module.exports = router;

