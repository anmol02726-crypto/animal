/**
 * filename: controllers/cases.controller.js
 * purpose: Rescue case reporting, listing, details, and stage transitions.
 * key functions: reportCase, listCases, listPublicCases, getCaseById, getCaseChainPublic, updateCaseStage
 * author: RESQ Backend Team
 */

const path = require("path");
const { getPool } = require("../config/db");
const { success, error } = require("../utils/response");
const { logInfo, logError } = require("../utils/logger");
const { analyzeAnimalPhoto } = require("../services/vitascore.service");
const { Joi } = require("../middleware/validate.middleware");
const rescueChainService = require("../services/rescuechain.service");

const pool = getPool();

const reportSchema = Joi.object({
  species: Joi.string().min(2).max(50).required(),
  description: Joi.string().max(2000).allow("", null),
  lat: Joi.number().required(),
  lng: Joi.number().required(),
  location_name: Joi.string().max(200).allow("", null),
  city_zone: Joi.string().max(100).allow("", null),
});

const reportCase = async (req, res) => {
  try {
    const { error: validationError, value } = reportSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });
    if (validationError) {
      const details = validationError.details.map((d) => ({
        field: d.path.join("."),
        message: d.message,
      }));
      return error(res, "Validation failed", 422, details);
    }

    const { species, description, lat, lng, location_name, city_zone } = value;
    const reporterId = req.user?.userId || null;

    const photoFile = req.file;
    const photoUrl = photoFile ? `/uploads/${path.basename(photoFile.path)}` : null;

    const aiResult = await analyzeAnimalPhoto(photoFile ? photoFile.path : path.join(__dirname, "..", "assets", "placeholder.jpg"));

    const vitaScore = aiResult.vitaScore;
    const severity = aiResult.severity;
    const aiNotes = aiResult.aiNotes;

    const insertResult = await pool.query(
      `INSERT INTO rescue_cases
       (reporter_id, species, description, photo_url, lat, lng, location_name, city_zone, vita_score, severity, ai_notes, current_stage)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'REPORTED')
       RETURNING id, created_at`,
      [
        reporterId,
        species,
        description,
        photoUrl,
        lat,
        lng,
        location_name,
        city_zone,
        vitaScore,
        severity,
        aiNotes,
      ]
    );

    const caseId = insertResult.rows[0].id;

    await pool.query(
      "INSERT INTO rescue_chain_events (case_id, from_stage, to_stage, triggered_by, notes) VALUES ($1,$2,$3,$4,$5)",
      [caseId, null, "REPORTED", reporterId, "Initial report created"]
    );

    logInfo("CASES", "REPORT", { caseId, reporterId });

    const responseCase = {
      id: caseId,
      species,
      description,
      photoUrl,
      lat,
      lng,
      locationName: location_name,
      city_zone,
      vitaScore,
      severity,
      aiNotes,
      dispatchRecommendation: null,
    };

    return success(res, { case: responseCase }, "Case reported");
  } catch (err) {
    logError("CASES", "REPORT_FAILED", err.message);
    return error(res, "Unable to report case", 500);
  }
};

const listCases = async (req, res) => {
  try {
    const { stage, severity, zone, limit = 20, offset = 0 } = req.query;
    const params = [];
    const where = [];

    if (stage) {
      params.push(stage);
      where.push(`current_stage = $${params.length}`);
    }
    if (severity) {
      params.push(severity);
      where.push(`severity = $${params.length}`);
    }
    if (zone) {
      params.push(zone);
      where.push(`city_zone = $${params.length}`);
    }

    params.push(limit);
    params.push(offset);

    const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const result = await pool.query(
      `SELECT id, species, city_zone, severity, current_stage, created_at, vita_score
       FROM rescue_cases
       ${whereClause}
       ORDER BY
         CASE WHEN severity = 'CRITICAL' THEN 1 WHEN severity = 'URGENT' THEN 2 ELSE 3 END,
         created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return success(res, { cases: result.rows }, "Cases");
  } catch (err) {
    logError("CASES", "LIST_FAILED", err.message);
    return error(res, "Unable to list cases", 500);
  }
};

const listPublicCases = async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT species, city_zone, severity, current_stage, created_at, response_minutes
       FROM rescue_cases
       WHERE is_public = TRUE
       ORDER BY created_at DESC
       LIMIT 100`
    );
    return success(res, { cases: result.rows }, "Public cases");
  } catch (err) {
    logError("CASES", "LIST_PUBLIC_FAILED", err.message);
    return error(res, "Unable to list public cases", 500);
  }
};

const getCaseById = async (req, res) => {
  try {
    const caseId = req.params.id;
    const caseResult = await pool.query("SELECT * FROM rescue_cases WHERE id = $1", [caseId]);
    if (caseResult.rowCount === 0) {
      return error(res, "Case not found", 404);
    }
    const caseRow = caseResult.rows[0];

    const chainResult = await pool.query(
      "SELECT id, from_stage, to_stage, triggered_by, notes, created_at FROM rescue_chain_events WHERE case_id = $1 ORDER BY created_at ASC",
      [caseId]
    );

    const assessmentsResult = await pool.query(
      "SELECT id, vet_id, notes, treatment_checklist, recommended_action, created_at FROM vet_assessments WHERE case_id = $1 ORDER BY created_at ASC",
      [caseId]
    );

    return success(
      res,
      {
        case: caseRow,
        rescue_chain_events: chainResult.rows,
        vet_assessments: assessmentsResult.rows,
      },
      "Case details"
    );
  } catch (err) {
    logError("CASES", "GET_BY_ID_FAILED", err.message);
    return error(res, "Unable to fetch case", 500);
  }
};

const getCaseChainPublic = async (req, res) => {
  try {
    const caseId = req.params.id;
    const caseResult = await pool.query(
      "SELECT id, species, city_zone, severity, current_stage, created_at, is_public FROM rescue_cases WHERE id = $1",
      [caseId]
    );
    if (caseResult.rowCount === 0) {
      return error(res, "Case not found", 404);
    }
    const caseRow = caseResult.rows[0];
    if (!caseRow.is_public) {
      return error(res, "This case is not public", 403);
    }
    const chainResult = await pool.query(
      "SELECT from_stage, to_stage, notes, created_at FROM rescue_chain_events WHERE case_id = $1 ORDER BY created_at ASC",
      [caseId]
    );

    return success(
      res,
      {
        case: caseRow,
        chain: chainResult.rows,
      },
      "Case chain"
    );
  } catch (err) {
    logError("CASES", "GET_CHAIN_PUBLIC_FAILED", err.message);
    return error(res, "Unable to fetch case chain", 500);
  }
};

const updateStageSchema = Joi.object({
  stage: Joi.string().required(),
  notes: Joi.string().max(2000).allow("", null),
});

const updateCaseStage = async (req, res) => {
  try {
    const caseId = req.params.id;
    const { error: validationError, value } = updateStageSchema.validate(req.body);
    if (validationError) {
      return error(res, "Validation failed", 422);
    }
    const { stage, notes } = value;
    const triggeredBy = req.user.userId;

    const result = await rescueChainService.handleStageTransition(caseId, stage, triggeredBy, notes);
    if (!result) {
      return error(res, "Invalid stage transition", 400);
    }
    return success(res, result, "Stage updated");
  } catch (err) {
    logError("CASES", "UPDATE_STAGE_FAILED", err.message);
    return error(res, "Unable to update stage", 500);
  }
};

module.exports = {
  reportCase,
  listCases,
  listPublicCases,
  getCaseById,
  getCaseChainPublic,
  updateCaseStage,
};

