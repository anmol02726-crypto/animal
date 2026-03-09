/**
 * filename: services/email.service.js
 * purpose: Nodemailer-based email helper functions for RESQ.
 * key functions: sendWelcomeEmail, sendReportConfirmationEmail, sendDispatchAlertEmail, sendRescueChainUpdateEmail, sendVetAssessmentEmail, sendWeeklyImpactEmail
 * author: RESQ Backend Team
 */

const { transporter, isConfigured, defaultFrom } = require("../config/mailer");
const { logInfo, logError } = require("../utils/logger");
const { getPool } = require("../config/db");

const pool = getPool();

const logNotification = async ({ userId, caseId, recipient, subject, message, status }) => {
  try {
    await pool.query(
      `INSERT INTO notification_log (user_id, case_id, type, recipient, subject, message, provider, status)
       VALUES ($1, $2, 'email', $3, $4, $5, $6, $7)`,
      [userId || null, caseId || null, recipient, subject, message, "nodemailer", status]
    );
  } catch (err) {
    logError("EMAIL_SERVICE", "LOG_NOTIFICATION_FAILED", err.message);
  }
};

const sendMailInternal = async ({ to, subject, html, meta = {} }) => {
  const recipient = to;
  if (!isConfigured || !transporter) {
    logInfo("EMAIL_SERVICE", "MOCK_EMAIL", { to, subject });
    await logNotification({
      userId: meta.userId,
      caseId: meta.caseId,
      recipient,
      subject,
      message: html,
      status: "sent",
    });
    return;
  }

  try {
    await transporter.sendMail({
      from: defaultFrom,
      to,
      subject,
      html,
    });
    logInfo("EMAIL_SERVICE", "EMAIL_SENT", { to, subject });
    await logNotification({
      userId: meta.userId,
      caseId: meta.caseId,
      recipient,
      subject,
      message: html,
      status: "sent",
    });
  } catch (err) {
    logError("EMAIL_SERVICE", "EMAIL_FAILED", err.message);
    await logNotification({
      userId: meta.userId,
      caseId: meta.caseId,
      recipient,
      subject,
      message: html,
      status: "failed",
    });
  }
};

const baseLayout = (title, bodyHtml) => `
  <div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#050816; padding:24px; color:#E5E7EB;">
    <div style="max-width:640px;margin:0 auto;border-radius:16px;background:#030712;border:1px solid rgba(248,113,113,0.2);overflow:hidden;">
      <div style="padding:16px 20px;border-bottom:1px solid rgba(248,113,113,0.25);display:flex;align-items:center;gap:8px;">
        <div style="width:32px;height:32px;border-radius:999px;border:2px solid #EF4444;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:16px;color:#F97316;">
          R
        </div>
        <div>
          <div style="font-weight:800;letter-spacing:0.12em;font-size:11px;color:#9CA3AF;">RESQ EMERGENCY NETWORK</div>
          <div style="font-weight:600;font-size:13px;color:#F3F4F6;">Every Second is a Life</div>
        </div>
      </div>
      <div style="padding:24px 20px 28px;">
        <h1 style="font-size:20px;margin:0 0 16px;color:#F9FAFB;">${title}</h1>
        ${bodyHtml}
      </div>
      <div style="padding:12px 20px;border-top:1px solid rgba(55,65,81,0.9);font-size:11px;color:#6B7280;display:flex;justify-content:space-between;">
        <span>RESQ · Mumbai · India</span>
        <span>Hackathon build — not for production use.</span>
      </div>
    </div>
  </div>
`;

const sendWelcomeEmail = (toEmail, fullName, role) => {
  const subject = "Welcome to RESQ — Every Second is a Life";
  const body = baseLayout(
    "Welcome to RESQ",
    `
      <p style="margin:0 0 12px;">Hi ${fullName || "there"},</p>
      <p style="margin:0 0 12px;">Thank you for joining the <strong>RESQ Emergency Network</strong> as a <strong>${role}</strong>.</p>
      <p style="margin:0 0 12px;">You can now help reduce response times for injured and distressed animals across the city.</p>
      <p style="margin:16px 0;">
        <a href="${process.env.FRONTEND_URL ||
          "http://localhost:3000"}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#EF4444;color:white;text-decoration:none;font-weight:600;font-size:13px;">
          Open RESQ App
        </a>
      </p>
    `
  );

  sendMailInternal({ to: toEmail, subject, html: body }).catch(() => {});
};

const sendReportConfirmationEmail = (toEmail, caseData) => {
  const subject = `RESQ: Your Report #${String(caseData.id).slice(0, 8)} has been received`;
  const body = baseLayout(
    "We’ve received your report",
    `
      <p style="margin:0 0 12px;">Thank you for reporting an animal in distress.</p>
      <p style="margin:0 0 8px;font-size:13px;color:#9CA3AF;">Case ID: <strong>${String(caseData.id).slice(
        0,
        8
      )}</strong></p>
      <p style="margin:0 0 8px;font-size:13px;">Species: <strong>${caseData.species}</strong></p>
      <p style="margin:0 0 12px;font-size:13px;">Location: <strong>${caseData.locationName}</strong></p>
      <p style="margin:0 0 12px;font-size:13px;">VitaScore: <strong>${caseData.vitaScore}</strong> (${caseData.severity})</p>
      <p style="margin:12px 0;">
        <a href="https://resq.in/rescue/${String(caseData.id).slice(
          0,
          8
        )}" style="display:inline-block;padding:8px 16px;border-radius:999px;background:#3B82F6;color:white;text-decoration:none;font-weight:600;font-size:12px;">
          Track Rescue Chain
        </a>
      </p>
    `
  );

  sendMailInternal({ to: toEmail, subject, html: body, meta: { caseId: caseData.id } }).catch(() => {});
};

const sendDispatchAlertEmail = (ngoCoordinatorEmail, caseData, dispatchedOperator) => {
  const subject = `[${caseData.severity}] New Dispatch — ${caseData.species} · ${caseData.locationName}`;
  const body = baseLayout(
    "New dispatch from RESQ",
    `
      <p style="margin:0 0 12px;">A new rescue case has been dispatched to your NGO.</p>
      <p style="margin:0 0 4px;font-size:13px;">Species: <strong>${caseData.species}</strong></p>
      <p style="margin:0 0 4px;font-size:13px;">Location: <strong>${caseData.locationName}</strong></p>
      <p style="margin:0 0 4px;font-size:13px;">VitaScore: <strong>${caseData.vitaScore}</strong> (${caseData.severity})</p>
      <p style="margin:8px 0 12px;font-size:13px;">Operator: <strong>${dispatchedOperator.full_name ||
        dispatchedOperator.name}</strong></p>
    `
  );

  sendMailInternal({
    to: ngoCoordinatorEmail,
    subject,
    html: body,
    meta: { caseId: caseData.id },
  }).catch(() => {});
};

const sendRescueChainUpdateEmail = (toEmail, reporterName, stage, caseData) => {
  const friendlyStage = stage.replace(/_/g, " ");
  const subject = `RESQ Update: Your reported animal is now ${friendlyStage}`;

  const body = baseLayout(
    "Rescue Chain updated",
    `
      <p style="margin:0 0 12px;">Hi ${reporterName || "there"},</p>
      <p style="margin:0 0 12px;">Your reported case is now at stage: <strong>${friendlyStage}</strong>.</p>
      <p style="margin:0 0 12px;font-size:13px;">Species: <strong>${caseData.species}</strong></p>
      <p style="margin:0 0 12px;font-size:13px;">Location: <strong>${caseData.locationName}</strong></p>
      <p style="margin:12px 0;">
        <a href="https://resq.in/rescue/${String(caseData.id).slice(
          0,
          8
        )}" style="display:inline-block;padding:8px 16px;border-radius:999px;background:#EF4444;color:white;text-decoration:none;font-weight:600;font-size:12px;">
          View Rescue Chain
        </a>
      </p>
    `
  );

  sendMailInternal({
    to: toEmail,
    subject,
    html: body,
    meta: { caseId: caseData.id },
  }).catch(() => {});
};

const sendVetAssessmentEmail = (coordinatorEmail, caseData, assessment, vetName) => {
  const subject = `Vet Assessment Added — Case #${String(caseData.id).slice(0, 8)}`;
  const checklist = assessment.treatment_checklist || {};
  const checklistItems = Object.entries(checklist)
    .map(
      ([key, value]) =>
        `<li style="margin-bottom:4px;"><strong>${key}:</strong> ${value ? "Yes" : "No"}</li>`
    )
    .join("");

  const body = baseLayout(
    "New vet assessment added",
    `
      <p style="margin:0 0 12px;">Vet <strong>${vetName}</strong> has added an assessment for this case.</p>
      <p style="margin:0 0 12px;font-size:13px;">Recommended action: <strong>${assessment.recommended_action}</strong></p>
      <p style="margin:0 0 8px;font-size:13px;">Notes:</p>
      <p style="margin:0 0 12px;font-size:13px;white-space:pre-line;">${assessment.notes}</p>
      <p style="margin:0 0 8px;font-size:13px;">Treatment checklist:</p>
      <ul style="font-size:13px;padding-left:18px;margin:0 0 12px;">${checklistItems}</ul>
    `
  );

  sendMailInternal({
    to: coordinatorEmail,
    subject,
    html: body,
    meta: { caseId: caseData.id },
  }).catch(() => {});
};

const sendWeeklyImpactEmail = (ngoEmail, ngoName, weeklyStats) => {
  const subject = `RESQ Weekly Impact Report — ${ngoName}`;
  const body = baseLayout(
    "Your weekly impact with RESQ",
    `
      <p style="margin:0 0 12px;">Here is your weekly impact summary.</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:12px;">
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #1F2937;">Rescues completed</td>
          <td style="padding:6px 8px;border-bottom:1px solid #1F2937;text-align:right;">${weeklyStats.rescues_completed}</td>
        </tr>
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #1F2937;">Avg response time</td>
          <td style="padding:6px 8px;border-bottom:1px solid #1F2937;text-align:right;">${weeklyStats.avg_response_minutes} min</td>
        </tr>
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #1F2937;">Success rate</td>
          <td style="padding:6px 8px;border-bottom:1px solid #1F2937;text-align:right;">${weeklyStats.success_rate}%</td>
        </tr>
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #1F2937;">Top rescuer</td>
          <td style="padding:6px 8px;border-bottom:1px solid #1F2937;text-align:right;">${weeklyStats.top_rescuer_name}</td>
        </tr>
      </table>
    `
  );

  sendMailInternal({
    to: ngoEmail,
    subject,
    html: body,
  }).catch(() => {});
};

module.exports = {
  sendWelcomeEmail,
  sendReportConfirmationEmail,
  sendDispatchAlertEmail,
  sendRescueChainUpdateEmail,
  sendVetAssessmentEmail,
  sendWeeklyImpactEmail,
};

