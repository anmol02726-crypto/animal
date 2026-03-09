/**
 * filename: services/rescuechain.service.js
 * purpose: Manage rescue chain stage transitions, stats and notifications.
 * key functions: isValidTransition, handleStageTransition, updateNGOStats
 * author: RESQ Backend Team
 */

const { getPool } = require("../config/db");
const { logInfo, logError } = require("../utils/logger");
const { sendRescueChainUpdateSMS } = require("./sms.service");
const { sendRescueChainUpdateEmail } = require("./email.service");
const { CASE_STAGES } = require("../utils/constants");
const { initSocket } = require("../config/socket"); // only for types; actual io passed in from server if needed

const pool = getPool();

const STAGE_ORDER = CASE_STAGES;

const isValidTransition = (fromStage, toStage) => {
  if (!fromStage) return toStage === "REPORTED";
  if (toStage === "CLOSED") return true;
  const fromIndex = STAGE_ORDER.indexOf(fromStage);
  const toIndex = STAGE_ORDER.indexOf(toStage);
  if (fromIndex === -1 || toIndex === -1) return false;
  return toIndex === fromIndex + 1;
};

const updateNGOStats = async (ngoId) => {
  try {
    const { rows } = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE current_stage IN ('REHABILITATED','CLOSED')) AS total_rescues,
              AVG(response_minutes) AS avg_response_minutes
       FROM rescue_cases
       WHERE assigned_ngo_id = $1`,
      [ngoId]
    );
    const stats = rows[0];
    const totalRescues = Number(stats.total_rescues || 0);
    const avgResponse = stats.avg_response_minutes || 0;

    await pool.query(
      "UPDATE ngos SET total_rescues = $1, avg_response_minutes = $2 WHERE id = $3",
      [totalRescues, avgResponse, ngoId]
    );
  } catch (err) {
    logError("RESCUECHAIN", "UPDATE_NGO_STATS_FAILED", err.message);
  }
};

const handleStageTransition = async (caseId, newStage, triggeredByUserId, notes) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const caseResult = await client.query(
      `SELECT rc.*, u.email AS reporter_email, u.full_name AS reporter_name, u.phone AS reporter_phone
       FROM rescue_cases rc
       LEFT JOIN users u ON rc.reporter_id = u.id
       WHERE rc.id = $1
       FOR UPDATE`,
      [caseId]
    );
    if (caseResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return null;
    }
    const currentCase = caseResult.rows[0];
    const fromStage = currentCase.current_stage;

    if (!isValidTransition(fromStage, newStage)) {
      await client.query("ROLLBACK");
      return null;
    }

    const now = new Date();
    let dispatchTime = currentCase.dispatch_time;
    let arrivalTime = currentCase.arrival_time;
    let closureTime = currentCase.closure_time;
    let responseMinutes = currentCase.response_minutes;

    if (newStage === "DISPATCHED" && !dispatchTime) {
      dispatchTime = now;
    } else if (newStage === "ON_SCENE" && !arrivalTime) {
      arrivalTime = now;
      if (currentCase.created_at) {
        const diffMs = now.getTime() - new Date(currentCase.created_at).getTime();
        responseMinutes = diffMs / 60000;
      }
    } else if (["REHABILITATED", "CLOSED"].includes(newStage) && !closureTime) {
      closureTime = now;
    }

    const updatedResult = await client.query(
      `UPDATE rescue_cases
       SET current_stage = $1,
           dispatch_time = COALESCE($2, dispatch_time),
           arrival_time = COALESCE($3, arrival_time),
           closure_time = COALESCE($4, closure_time),
           response_minutes = COALESCE($5, response_minutes),
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [newStage, dispatchTime, arrivalTime, closureTime, responseMinutes, caseId]
    );
    const updatedCase = updatedResult.rows[0];

    await client.query(
      "INSERT INTO rescue_chain_events (case_id, from_stage, to_stage, triggered_by, notes) VALUES ($1,$2,$3,$4,$5)",
      [caseId, fromStage, newStage, triggeredByUserId, notes || null]
    );

    await client.query("COMMIT");

    if (updatedCase.assigned_ngo_id) {
      updateNGOStats(updatedCase.assigned_ngo_id).catch(() => {});
    }

    if (updatedCase.reporter_phone) {
      sendRescueChainUpdateSMS(updatedCase.reporter_phone, newStage, caseId, { caseId });
    }
    if (updatedCase.reporter_email) {
      sendRescueChainUpdateEmail(
        updatedCase.reporter_email,
        updatedCase.reporter_name,
        newStage,
        {
          id: updatedCase.id,
          species: updatedCase.species,
          locationName: updatedCase.location_name,
        }
      );
    }

    logInfo("RESCUECHAIN", "STAGE_UPDATED", { caseId, fromStage, newStage });

    return {
      case: updatedCase,
    };
  } catch (err) {
    await pool.query("ROLLBACK");
    logError("RESCUECHAIN", "HANDLE_TRANSITION_FAILED", err.message);
    throw err;
  } finally {
    client.release();
  }
};

module.exports = {
  STAGE_ORDER,
  isValidTransition,
  handleStageTransition,
  updateNGOStats,
};

