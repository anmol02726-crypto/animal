/**
 * filename: routes/cases.routes.js
 * purpose: Rescue cases CRUD and rescue chain endpoints.
 * key routes: /report, /, /public, /:id, /:id/chain, /:id/stage
 * author: RESQ Backend Team
 */

const express = require("express");
const casesController = require("../controllers/cases.controller");
const { verifyToken, requireRole } = require("../middleware/auth.middleware");
const { upload } = require("../middleware/upload.middleware");

const router = express.Router();

// Allow anonymous reports for hackathon demo (reporter_id may be null).
router.post("/report", upload.single("photo"), casesController.reportCase);

router.get("/", verifyToken, requireRole("ngo_operator", "vet", "admin"), casesController.listCases);
router.get("/public", casesController.listPublicCases);
router.get("/:id", verifyToken, casesController.getCaseById);
router.get("/:id/chain", casesController.getCaseChainPublic);
router.patch("/:id/stage", verifyToken, casesController.updateCaseStage);

module.exports = router;

