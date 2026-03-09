/**
 * filename: utils/logger.js
 * purpose: Centralized timestamped console logger for RESQ backend.
 * key functions: logInfo, logWarn, logError
 * author: RESQ Backend Team
 */

const getTimestamp = () => new Date().toISOString();

const format = (level, module, action, details) => {
  const msg = typeof details === "string" ? details : JSON.stringify(details || {});
  return `[${getTimestamp()}] [${level}] [${module}] [${action}] ${msg}`;
};

exports.logInfo = (module, action, details) => {
  // eslint-disable-next-line no-console
  console.log(format("INFO", module, action, details));
};

exports.logWarn = (module, action, details) => {
  // eslint-disable-next-line no-console
  console.warn(format("WARN", module, action, details));
};

exports.logError = (module, action, details) => {
  // eslint-disable-next-line no-console
  console.error(format("ERROR", module, action, details));
};

