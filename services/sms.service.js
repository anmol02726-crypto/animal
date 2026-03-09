/**
 * filename: services/sms.service.js
 * purpose: Twilio SMS sending helpers for RESQ notifications.
 * key functions: sendOTP, sendDispatchSMS, sendDispatchConfirmationSMS, sendRescueChainUpdateSMS, sendVetNotificationSMS, sendRescuerVetNotesSMS
 * author: RESQ Backend Team
 */

const dotenv = require("dotenv");
const { twilioClient, isConfigured } = require("../config/twilio");
const { logInfo, logError } = require("../utils/logger");
const { getPool } = require("../config/db");

dotenv.config();

const pool = getPool();
const TWILIO_NUMBER = process.env.TWILIO_PHONE_NUMBER;

const logNotification = async ({ userId, caseId, type, recipient, subject, message, provider, status }) => {
  try {
    await pool.query(
      `INSERT INTO notification_log (user_id, case_id, type, recipient, subject, message, provider, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [userId || null, caseId || null, type, recipient, subject, message, provider, status]
    );
  } catch (err) {
    logError("SMS_SERVICE", "LOG_NOTIFICATION_FAILED", err.message);
  }
};

const sendSmsInternal = async (to, body, meta = {}) => {
  const recipient = to;
  const subject = meta.subject || "";

  if (!isConfigured || !TWILIO_NUMBER) {
    logInfo("SMS_SERVICE", "MOCK_SMS", { to, body });
    await logNotification({
      userId: meta.userId,
      caseId: meta.caseId,
      type: "sms",
      recipient,
      subject,
      message: body,
      provider: "mock",
      status: "sent",
    });
    return;
  }

  try {
    await twilioClient.messages.create({
      from: TWILIO_NUMBER,
      to,
      body,
    });
    logInfo("SMS_SERVICE", "SMS_SENT", { to, body });
    await logNotification({
      userId: meta.userId,
      caseId: meta.caseId,
      type: "sms",
      recipient,
      subject,
      message: body,
      provider: "twilio",
      status: "sent",
    });
  } catch (err) {
    logError("SMS_SERVICE", "SMS_FAILED", err.message);
    await logNotification({
      userId: meta.userId,
      caseId: meta.caseId,
      type: "sms",
      recipient,
      subject,
      message: body,
      provider: "twilio",
      status: "failed",
    });
  }
};

const sendOTP = (phone, otp, meta = {}) => {
  const message = `Your RESQ verification code is: ${otp}. Valid for 5 minutes. Do not share this code.`;
  // fire-and-forget
  sendSmsInternal(phone, message, meta).catch(() => {});
};

const sendDispatchSMS = (operatorPhone, caseDetails, meta = {}) => {
  const message = `RESQ DISPATCH: ${caseDetails.species} in distress at ${caseDetails.locationName}. VitaScore: ${caseDetails.vitaScore} (${caseDetails.severity}). Open RESQ app to accept. Case #${String(
    caseDetails.id
  ).slice(0, 8)}`;
  sendSmsInternal(operatorPhone, message, meta).catch(() => {});
};

const sendDispatchConfirmationSMS = (reporterPhone, operatorName, etaMinutes, caseId, meta = {}) => {
  const message = `RESQ: Help is coming! ${operatorName} has been dispatched. ETA: ~${etaMinutes} min. Track live: resq.in/rescue/${String(
    caseId
  ).slice(0, 8)}`;
  sendSmsInternal(reporterPhone, message, meta).catch(() => {});
};

const sendRescueChainUpdateSMS = (reporterPhone, stage, caseId, meta = {}) => {
  const stageMessages = {
    DISPATCHED: "A rescuer has been dispatched to your reported animal.",
    EN_ROUTE: "The rescuer is on the way.",
    ON_SCENE: "The rescuer has reached your animal.",
    AT_SHELTER: "Your animal has been brought to a shelter.",
    UNDER_TREATMENT: "Your animal is now under veterinary treatment.",
    REHABILITATED: "Great news! Your reported animal has been rehabilitated.",
  };
  const base = stageMessages[stage] || "Your case has been updated.";
  const message = `RESQ Update: ${base} Track: resq.in/rescue/${String(caseId).slice(0, 8)}`;
  sendSmsInternal(reporterPhone, message, meta).catch(() => {});
};

const sendVetNotificationSMS = (vetPhone, caseDetails, meta = {}) => {
  const message = `RESQ: New ${caseDetails.severity} case needs remote triage. ${caseDetails.species}, ${caseDetails.locationName}. VitaScore: ${caseDetails.vitaScore}. Open RESQ to join.`;
  sendSmsInternal(vetPhone, message, meta).catch(() => {});
};

const sendRescuerVetNotesSMS = (rescuerPhone, vetName, notes, meta = {}) => {
  const shortNotes = notes.length > 100 ? `${notes.slice(0, 100)}...` : notes;
  const message = `RESQ Vet Note from ${vetName}: ${shortNotes} — Check app for full assessment.`;
  sendSmsInternal(rescuerPhone, message, meta).catch(() => {});
};

module.exports = {
  sendOTP,
  sendDispatchSMS,
  sendDispatchConfirmationSMS,
  sendRescueChainUpdateSMS,
  sendVetNotificationSMS,
  sendRescuerVetNotesSMS,
};

