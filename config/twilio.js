/**
 * filename: config/twilio.js
 * purpose: Initialize Twilio REST client for SMS delivery.
 * key exports: twilioClient, isConfigured
 * author: RESQ Backend Team
 */

const dotenv = require("dotenv");
const { logInfo, logWarn } = require("../utils/logger");

dotenv.config();

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;

let twilioClient = null;
let isConfigured = false;

if (accountSid && authToken) {
  // Lazy require to avoid error when not configured
  // eslint-disable-next-line global-require
  const twilio = require("twilio");
  twilioClient = twilio(accountSid, authToken);
  isConfigured = true;
  logInfo("TWILIO", "INIT", "Twilio client configured");
} else {
  logWarn("TWILIO", "INIT_SKIPPED", "Twilio credentials not set; SMS will be mocked.");
}

module.exports = {
  twilioClient,
  isConfigured,
};

