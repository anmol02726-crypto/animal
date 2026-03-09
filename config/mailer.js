/**
 * filename: config/mailer.js
 * purpose: Nodemailer transporter setup for RESQ email notifications.
 * key exports: transporter, isConfigured
 * author: RESQ Backend Team
 */

const nodemailer = require("nodemailer");
const dotenv = require("dotenv");
const { logInfo, logWarn } = require("../utils/logger");

dotenv.config();

const {
  MAIL_HOST,
  MAIL_PORT,
  MAIL_USER,
  MAIL_PASS,
  MAIL_FROM,
} = process.env;

let transporter = null;
let isConfigured = false;

if (MAIL_HOST && MAIL_PORT && MAIL_USER && MAIL_PASS) {
  transporter = nodemailer.createTransport({
    host: MAIL_HOST,
    port: Number(MAIL_PORT),
    secure: false,
    auth: {
      user: MAIL_USER,
      pass: MAIL_PASS,
    },
  });
  isConfigured = true;
  logInfo("MAILER", "INIT", "Nodemailer transporter configured");
} else {
  logWarn("MAILER", "INIT_SKIPPED", "Mailer env variables not set; emails will be mocked.");
}

module.exports = {
  transporter,
  isConfigured,
  defaultFrom: MAIL_FROM || "RESQ <no-reply@resq.local>",
};

