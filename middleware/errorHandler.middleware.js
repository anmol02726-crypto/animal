/**
 * filename: middleware/errorHandler.middleware.js
 * purpose: Global Express error handler with safe responses.
 * key exports: errorHandler
 * author: RESQ Backend Team
 */

const { error } = require("../utils/response");
const { logError } = require("../utils/logger");

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const status = err.statusCode || 500;
  const isProd = process.env.NODE_ENV === "production";

  logError("ERROR_HANDLER", "UNCAUGHT", {
    message: err.message,
    stack: err.stack,
  });

  const message =
    status >= 500 ? "Internal server error. Please try again later." : err.message || "Request failed";

  const details = isProd
    ? null
    : {
        stack: err.stack,
      };

  return error(res, message, status, details);
};

module.exports = errorHandler;

